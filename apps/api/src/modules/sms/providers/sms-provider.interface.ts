export interface SmsSendResult {
  succeeded: boolean;
  providerName: string;
  providerRef?: string | null;
  errorMessage?: string | null;
}

export interface SmsProvider {
  readonly name: string;
  send(phone: string, body: string): Promise<SmsSendResult>;
}

export const SMS_PROVIDER_TOKEN = 'SMS_PROVIDER_TOKEN';
