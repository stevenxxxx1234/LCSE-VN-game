import { SiliconCloudConfig } from '../types';
import { AIError } from './AIError';
import { buildSpeechProviderRequest, getSpeechRequestUrl } from './speechProviderAdapter';
import { createSerialPromiseQueue, getFishSpeechRetryDelayMs, getSpeechRequestTimeoutMs, isRetryableFishSpeechStatus, MAX_FISH_SPEECH_RETRIES } from './speechRequestReliability';

async function readSpeechErrorDetails(response: Response): Promise<{ body: any; message: string }> {
    const contentType = response.headers.get('content-type') || '';
    try {
        if (contentType.toLowerCase().includes('json')) {
            const body = await response.json();
            const message = body?.message || body?.error?.message || JSON.stringify(body);
            return { body, message: String(message || '') };
        }
        return { body: null, message: await response.text().catch(() => '') };
    } catch {
        return { body: null, message: '无法解析服务商错误响应。' };
    }
}

async function handleSpeechApiError(response: Response, provider: 'openai-compatible' | 'fish-audio'): Promise<never> {
    const { body, message } = await readSpeechErrorDetails(response);
    const detail = message ? ` 服务商详情：${message}` : '';
    let errorMessage = `语音 API 请求失败（HTTP ${response.status}）。`;

    if (provider === 'fish-audio') {
        const proxyCode = typeof body?.code === 'string' && body.code.startsWith('LOCAL_FISH_PROXY_')
            ? body.code.slice('LOCAL_FISH_PROXY_'.length)
            : '';
        if (proxyCode) {
            throw new AIError(`本地 Fish Audio 代理连接失败（${proxyCode}）。这不是 API 密钥/模型配置被锁定；配置已保留，请检查 start.bat 终端中的 [Fish Audio proxy] 日志后重新检测。${detail}`, body);
        }
        switch (response.status) {
            case 400:
                errorMessage = `Fish Audio 拒绝了请求。请核对 reference_id、模型和文本参数。${detail}`;
                break;
            case 401:
                errorMessage = `Fish Audio API 密钥无效或已失效，请检查密钥。${detail}`;
                break;
            case 402:
                errorMessage = `Fish Audio 账户额度不足；免费开发测试可使用 s3-pro-free。${detail}`;
                break;
            case 403:
                errorMessage = `Fish Audio 拒绝了当前账户或模型的访问权限。${detail}`;
                break;
            case 404:
                errorMessage = `Fish Audio 接口或 reference_id 不存在，请核对 API 地址和声音模型 ID。${detail}`;
                break;
            case 429:
                errorMessage = `Fish Audio 请求频率或并发额度已达到限制，请稍后重试。${detail}`;
                break;
            default:
                errorMessage = `Fish Audio 返回错误（HTTP ${response.status}）。${detail}`;
                break;
        }
    } else {
        if (response.status === 401) errorMessage = `语音 API 密钥无效或权限不足。${detail}`;
        else if (response.status === 404) errorMessage = `语音 API 资源未找到，请检查 API 地址、模型 ID 和音色 ID。${detail}`;
        else errorMessage += detail;
    }

    throw new AIError(errorMessage, body);
}

const enqueueFishSpeech = createSerialPromiseQueue();
// Preserve the pre-existing timeout for SiliconFlow/OpenAI-compatible providers.
const OPENAI_COMPATIBLE_SPEECH_TIMEOUT_MS = 120_000;
const sleep = (milliseconds: number): Promise<void> => new Promise(resolve => setTimeout(resolve, milliseconds));

async function generateSpeechFromRequest(
    request: ReturnType<typeof buildSpeechProviderRequest>,
    endpoint: string,
    sourceText: string,
): Promise<string> {
    let retryCount = 0;
    const requestTimeoutMs = request.provider === 'fish-audio'
        ? getSpeechRequestTimeoutMs(sourceText)
        : OPENAI_COMPATIBLE_SPEECH_TIMEOUT_MS;
    while (true) {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), requestTimeoutMs);
        try {
            const response = await fetch(endpoint, {
                method: 'POST',
                headers: request.headers,
                body: request.body,
                signal: controller.signal,
            });

            const isLocalProxyFailure = response.headers.get('x-vn-fish-proxy-error') === '1';
            if (request.provider === 'fish-audio' && !isLocalProxyFailure && !response.ok &&
                isRetryableFishSpeechStatus(response.status) && retryCount < MAX_FISH_SPEECH_RETRIES) {
                const retryAfter = response.headers.get('retry-after');
                try { await response.body?.cancel(); } catch { /* release response before retry */ }
                clearTimeout(timeoutId);
                retryCount += 1;
                await sleep(getFishSpeechRetryDelayMs(retryCount, retryAfter));
                continue;
            }

            if (!response.ok) await handleSpeechApiError(response, request.provider);

            const contentType = response.headers.get('content-type') || '';
            if (request.provider === 'fish-audio' && contentType.toLowerCase().includes('application/json')) {
                const { message } = await readSpeechErrorDetails(response);
                throw new AIError(`Fish Audio 返回了 JSON 而不是音频数据。${message}`);
            }
            const responseBlob = await response.blob();
            if (responseBlob.size === 0) {
                throw new AIError(`${request.provider === 'fish-audio' ? 'Fish Audio' : '语音服务商'}请求成功，但返回的音频内容为空。`);
            }
            const audioBlob = request.provider === 'fish-audio'
                ? new Blob([responseBlob], { type: 'audio/mpeg' })
                : responseBlob;
            return URL.createObjectURL(audioBlob);
        } catch (err) {
            if (err instanceof AIError) throw err;
            if (err instanceof Error && err.name === 'AbortError') {
                const timeoutSeconds = Math.round(requestTimeoutMs / 1000);
                const timeoutMessage = request.provider === 'fish-audio'
                    ? `Fish Audio 语音请求超过 ${timeoutSeconds} 秒仍未完整返回，已自动终止。Fish Audio 所有请求统一使用 1700 秒时限，不按文本长度分档。这表示完整音频响应未在时限内返回，不代表 Fish Audio 判定文本违规。请检查 Fish Audio 服务响应、模型状态和声音模型 ID。`
                    : `语音请求超过 ${timeoutSeconds} 秒仍未完整返回，已自动终止。当前 OpenAI 兼容服务商的原有请求时限保持不变。请检查服务响应、模型状态和音色配置。`;
                throw new AIError(timeoutMessage, err);
            }
            let message = '连接语音服务时出错。';
            if (err instanceof TypeError && err.message === 'Failed to fetch') {
                message += request.provider === 'fish-audio' && import.meta.env.DEV
                    ? ' 浏览器无法连接本机 Vite 服务或本机代理没有返回响应。请确认 start.bat 窗口仍在运行；若窗口仍在，查看终端是否出现 [Fish Audio proxy] 错误代码。当前请求经 localhost 同源代理，不是浏览器直接跨域访问 Fish Audio。'
                    : ' 浏览器无法读取远程语音 API 响应；当前运行方式可能是静态部署直连，请检查服务商 CORS、网络/TLS 和部署端代理配置。';
            } else if (err instanceof Error) {
                message += ` 错误详情: ${err.message}`;
            }
            throw new AIError(message, err);
        } finally {
            clearTimeout(timeoutId);
        }
    }
}

export async function generateSpeech(text: string, config: SiliconCloudConfig): Promise<string> {
    const { apiUrl, apiKey, model, voice } = config;
    if (!text?.trim() || !apiUrl?.trim() || !apiKey?.trim() || !model?.trim() || !voice?.trim()) {
        throw new AIError('语音生成未启动：请完整填写语音 API 地址、密钥、模型 ID、音色/reference_id 和待合成文本。');
    }

    const request = buildSpeechProviderRequest({
        apiUrl: apiUrl.trim(),
        apiKey: apiKey.trim(),
        model: model.trim(),
        voice: voice.trim(),
    }, text);
    const endpoint = getSpeechRequestUrl(request, import.meta.env.DEV);
    const run = () => generateSpeechFromRequest(request, endpoint, text);
    // Per-tab queue complements the Vite proxy's process-wide maxSockets=1 queue.
    // SiliconFlow/OpenAI-compatible providers retain their original behavior.
    return request.provider === 'fish-audio' ? enqueueFishSpeech(run) : run();
}

export async function testSiliconCloudConnection(config: SiliconCloudConfig): Promise<{ success: boolean, message: string }> {
    try {
        const audioUrl = await generateSpeech("测试", config);
        URL.revokeObjectURL(audioUrl); // Clean up the created blob URL
        return { success: true, message: '语音模型连接成功！' };
    } catch (err) {
        const message = err instanceof Error ? err.message : '发生未知错误。';
        return { success: false, message: `连接失败: ${message}` };
    }
}

export async function playTestVoice(config: SiliconCloudConfig): Promise<void> {
    try {
        const audioUrl = await generateSpeech("你好，这是一个音色测试。", config);
        const audio = new Audio(audioUrl);
        audio.play();
        audio.onended = () => {
            URL.revokeObjectURL(audioUrl); // Clean up after playing
        };
    } catch (err) {
        const message = err instanceof Error ? err.message : '发生未知错误。';
        throw new AIError(`音色播放失败: ${message}`, err);
    }
}
