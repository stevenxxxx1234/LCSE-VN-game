export interface WorldAdvanceCharacterCommandParametersInput {
  elapsedHours: number;
  billableHours: number;
  fields: readonly string[];
  salaryPayments: number;
  lifecycleEvent?: string;
  inheritanceEventId?: string;
}

/** Build deterministic audit metadata without serializing absent optional values as `undefined`. */
export function buildWorldAdvanceCharacterCommandParameters(input: WorldAdvanceCharacterCommandParametersInput): Record<string, unknown> {
  const parameters: Record<string, unknown> = {
    elapsedHours: input.elapsedHours,
    billableHours: input.billableHours,
    fields: [...input.fields],
    salaryPayments: input.salaryPayments,
  };
  if (input.lifecycleEvent) parameters.lifecycleEvent = input.lifecycleEvent;
  if (input.inheritanceEventId) parameters.inheritanceEventId = input.inheritanceEventId;
  return parameters;
}
