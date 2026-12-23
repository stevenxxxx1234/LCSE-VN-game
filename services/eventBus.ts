// services/eventBus.ts

type EventCallback = (data?: any) => void;

/**
 * 一个简单的单例事件总线，用于在应用程序的不同部分之间进行解耦通信。
 * 这对于实现“投石入海”的涟漪效应至关重要。
 */
class EventBus {
    private listeners: { [key: string]: EventCallback[] } = {};

    /**
     * 订阅一个事件。
     * @param event 事件名称。
     * @param callback 事件触发时调用的回调函数。
     */
    on(event: string, callback: EventCallback): void {
        if (!this.listeners[event]) {
            this.listeners[event] = [];
        }
        this.listeners[event].push(callback);
    }

    /**
     * 取消订阅一个事件。
     * @param event 事件名称。
     * @param callback 要移除的回调函数。
     */
    off(event: string, callback: EventCallback): void {
        if (!this.listeners[event]) return;
        this.listeners[event] = this.listeners[event].filter(
            (listener) => listener !== callback
        );
    }

    /**
     * 发出一个事件，触发所有订阅该事件的回调。
     * @param event 事件名称。
     * @param data 传递给回调函数的数据。
     */
    emit(event: string, data?: any): void {
        if (!this.listeners[event]) return;
        this.listeners[event].forEach((listener) => {
            try {
                listener(data);
            } catch (error) {
                console.error(`Error in event listener for '${event}':`, error);
            }
        });
    }
}

export const eventBus = new EventBus();