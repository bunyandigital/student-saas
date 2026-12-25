import { Module } from '@nestjs/common';
import { SmsController } from './sms.controller';
import { SmsService } from './sms.service';
import { SmsWorker } from './worker/sms.worker';

@Module({
  controllers: [SmsController],
  providers: [SmsService, SmsWorker],
  exports: [SmsService],
})
export class SmsModule {}
