import type { ProfessionPrivateServicePolicyV1 } from './professionDefinitionCatalog';
export type ProfessionPrivateServiceTargetStatusV1='NOT_REQUIRED'|'ELIGIBLE'|'BLOCKED'|'UNKNOWN';
export interface ProfessionPrivateServiceTargetEvaluationV1 {
  status: ProfessionPrivateServiceTargetStatusV1;
  targetCharacterId?: string;
  shouldBindTarget: boolean;
  reasons: string[];
}
export interface ProfessionPrivateServiceHistoryEvidenceV1 {
  professionId?: string; providerCharacterId?: string; clientCharacterId?: string; status?: string;
}
const validId=(value:unknown):value is string=>typeof value==='string'&&value.trim().length>0;
const unique=(values:readonly string[])=>[...new Set(values)];
/** First delivered bilateral service binds the sole client; later service is restricted to that client. */
export function inspectProfessionPrivateServiceTargetV1(input:{
  policy?:ProfessionPrivateServicePolicyV1; professionId:string; providerCharacterId:string;
  requestedClientCharacterId:string; existingTargetCharacterId?:string;
  serviceHistory:readonly ProfessionPrivateServiceHistoryEvidenceV1[];
}):ProfessionPrivateServiceTargetEvaluationV1 {
  if(!input.policy)return {status:'NOT_REQUIRED',shouldBindTarget:false,reasons:[]};
  if(input.policy.enabled!==true||input.policy.targetCardinality!=='exactly-one-character')
    return {status:'UNKNOWN',shouldBindTarget:false,reasons:['PRIVATE_SERVICE_POLICY_UNSUPPORTED']};
  if(!validId(input.professionId)||!validId(input.providerCharacterId)||!validId(input.requestedClientCharacterId)
    ||!Array.isArray(input.serviceHistory))
    return {status:'UNKNOWN',shouldBindTarget:false,reasons:['PRIVATE_SERVICE_IDENTITY_OR_HISTORY_INVALID']};
  if(input.providerCharacterId===input.requestedClientCharacterId)
    return {status:'BLOCKED',shouldBindTarget:false,reasons:['PRIVATE_SERVICE_PROVIDER_CANNOT_BE_OWN_CLIENT']};
  if(input.existingTargetCharacterId!==undefined&&!validId(input.existingTargetCharacterId))
    return {status:'UNKNOWN',shouldBindTarget:false,reasons:['PRIVATE_SERVICE_BOUND_TARGET_INVALID']};
  // serviceHistory is capped at 500 rows. A truncated unbound history cannot prove exclusivity.
  if(!input.existingTargetCharacterId&&input.serviceHistory.length>=500)
    return {status:'UNKNOWN',shouldBindTarget:false,reasons:['PRIVATE_SERVICE_HISTORY_TRUNCATED_WITHOUT_TARGET_BINDING']};
  const relevant=input.serviceHistory.filter(row=>row?.professionId===input.professionId);
  const clientIds:string[]=[];
  for(const row of relevant){
    if(row.providerCharacterId!==input.providerCharacterId||row.status!=='delivered'||!validId(row.clientCharacterId))
      return {status:'UNKNOWN',shouldBindTarget:false,reasons:['PRIVATE_SERVICE_RECEIPT_EVIDENCE_INVALID']};
    clientIds.push(row.clientCharacterId);
  }
  const clients=unique(clientIds);
  if(clients.length>1)return {status:'BLOCKED',shouldBindTarget:false,reasons:['PRIVATE_SERVICE_HISTORY_HAS_MULTIPLE_CLIENTS']};
  const historyTarget=clients[0];
  if(input.existingTargetCharacterId&&historyTarget&&input.existingTargetCharacterId!==historyTarget)
    return {status:'BLOCKED',shouldBindTarget:false,reasons:['PRIVATE_SERVICE_TARGET_HISTORY_CONFLICT']};
  const established=input.existingTargetCharacterId||historyTarget;
  if(established&&established!==input.requestedClientCharacterId)
    return {status:'BLOCKED',shouldBindTarget:false,reasons:['PRIVATE_SERVICE_EXACTLY_ONE_CLIENT_REQUIRED']};
  return {status:'ELIGIBLE',targetCharacterId:established||input.requestedClientCharacterId,
    shouldBindTarget:!input.existingTargetCharacterId,reasons:[]};
}
