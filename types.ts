
export enum ChargePointStatus {
  Available = 'Available',
  Preparing = 'Preparing',
  Charging = 'Charging',
  SuspendedEV = 'SuspendedEV',
  SuspendedEVSE = 'SuspendedEVSE',
  Finishing = 'Finishing',
  Reserved = 'Reserved',
  Unavailable = 'Unavailable',
  Faulted = 'Faulted'
}

export enum CCSState {
  Unmated = 'Unmated (State A, 12V)',
  Mated = 'Mated (State B1, 9V)',
  Initialize = 'Initialize (PWM 5%)',
  CableCheck = 'Cable Check (Isolation)',
  Precharge = 'Precharge (Voltage Sync)',
  PowerDelivery = 'Power Delivery (Charge)',
  PowerDown = 'Power Down (Shutdown)',
  WeldingCheck = 'Welding Check'
}

export type OcppMessageType = 'CALL' | 'CALLRESULT' | 'CALLERROR' | 'PLC';

export interface OcppMessage {
  id: string;
  timestamp: number;
  direction: 'OUT' | 'IN';
  type: OcppMessageType;
  action?: string;
  payload: any;
}

export interface ChargingProfile {
  chargingProfileId: number;
  stackLevel: number;
  limit: number;
  purpose: string;
}

export interface ChargingSession {
  transactionId?: number;
  energyUsed: number;
  powerKw: number;
  soc: number;
  demandVoltage: number;
  demandCurrent: number;
  supplyVoltage: number;
  supplyCurrent: number;
  cost: number;
  startSoc: number;
  powerLimitKw: number;
  activeProfiles: ChargingProfile[];
  pwmDutyCycle: number;
  cpVoltage: number;
}

export interface InternalDiagnostics {
  temperature: number;
  fanSpeed: number;
  cpuUsage: number;
  memoryUsage: number;
  lastHeartbeat: number;
  configuration: Record<string, string>;
}
