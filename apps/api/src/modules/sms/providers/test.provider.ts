import { SmsProvider, SmsSendResult } from './sms-provider.interface';

/**
 * Used when the tenant is in TEST mode: nothing leaves the server, but the
 * request is still recorded as SENT so the teacher can see the full flow.
 */
export class TestSmsProvider implements SmsProvider {
  readonly name = 'test';

  async send(_phone: string, _body: string): Promise<SmsSendResult> {
    return { succeeded: true, providerName: this.name, providerRef: `test-${Date.now()}` };
  }
}
