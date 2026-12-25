import { Logger } from '@nestjs/common';
import { SmsProvider, SmsSendResult } from './sms-provider.interface';

/**
 * Default development provider: logs the message instead of sending it.
 * Swap it with the HTTP adapter (or a real Egyptian gateway) without touching
 * any business logic — Architecture section 4 (Adapter Pattern is mandatory).
 */
export class ConsoleSmsProvider implements SmsProvider {
  readonly name = 'console';
  private readonly logger = new Logger('SmsConsoleProvider');

  async send(phone: string, body: string): Promise<SmsSendResult> {
    this.logger.log(`[SMS -> ${phone}] ${body}`);
    return { succeeded: true, providerName: this.name, providerRef: `console-${Date.now()}` };
  }
}
