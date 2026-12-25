import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SmsService } from '../sms.service';

/**
 * Polling worker (no Redis in the MVP, by design — PRD 5.5).
 * The SmsQueueService interface is the seam: replacing this poller with
 * BullMQ later touches only this file.
 */
@Injectable()
export class SmsWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SmsWorker.name);
  private timer?: NodeJS.Timeout;
  private busy = false;

  constructor(
    private readonly sms: SmsService,
    private readonly config: ConfigService,
  ) {}

  onModuleInit(): void {
    const enabled = this.config.get<boolean>('sms.workerEnabled') ?? true;
    if (!enabled) {
      this.logger.warn('SMS worker disabled (SMS_WORKER_ENABLED=false)');
      return;
    }
    const interval = this.config.get<number>('sms.workerIntervalMs') ?? 15000;
    this.timer = setInterval(() => void this.tick(), interval);
    this.timer.unref?.();
    this.logger.log('SMS worker polling every ' + interval + 'ms');
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async tick(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      const result = await this.sms.processPending(20);
      if (result.processed > 0) {
        this.logger.log(
          'SMS batch: processed=' + result.processed + ' sent=' + result.sent + ' failed=' + result.failed,
        );
      }
    } catch (error) {
      this.logger.error('SMS worker tick failed: ' + (error as Error).message);
    } finally {
      this.busy = false;
    }
  }
}
