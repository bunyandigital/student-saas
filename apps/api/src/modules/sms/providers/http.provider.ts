import { SmsProvider, SmsSendResult } from './sms-provider.interface';

export interface HttpProviderOptions {
  url: string;
  token?: string;
  sender?: string;
}

/**
 * Generic HTTP adapter. Works with any gateway that accepts
 * { to, message, sender } and returns 2xx on success, so switching from the
 * console provider to a real Egyptian gateway is configuration only.
 */
export class HttpSmsProvider implements SmsProvider {
  readonly name = 'http';

  constructor(private readonly options: HttpProviderOptions) {}

  async send(phone: string, body: string): Promise<SmsSendResult> {
    if (!this.options.url) {
      return { succeeded: false, providerName: this.name, errorMessage: 'SMS_HTTP_URL is not configured' };
    }
    try {
      const response = await fetch(this.options.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(this.options.token ? { Authorization: `Bearer ${this.options.token}` } : {}),
        },
        body: JSON.stringify({ to: phone, message: body, sender: this.options.sender }),
      });
      if (!response.ok) {
        const text = await response.text();
        return {
          succeeded: false,
          providerName: this.name,
          errorMessage: `HTTP ${response.status}: ${text.slice(0, 300)}`,
        };
      }
      const payload = (await response.json().catch(() => ({}))) as { id?: string; message_id?: string };
      return {
        succeeded: true,
        providerName: this.name,
        providerRef: payload.id ?? payload.message_id ?? `http-${Date.now()}`,
      };
    } catch (error) {
      return {
        succeeded: false,
        providerName: this.name,
        errorMessage: error instanceof Error ? error.message : 'Unknown provider error',
      };
    }
  }
}
