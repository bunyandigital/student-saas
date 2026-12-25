import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequestAuth } from '../../common/types/auth.types';
import { CreateGuardianDto, GuardianPhoneDto, UpdateGuardianDto } from './dto/guardian.dto';
import { GuardiansService } from './guardians.service';

@ApiTags('guardians')
@ApiBearerAuth()
@Controller('guardians')
export class GuardiansController {
  constructor(private readonly guardians: GuardiansService) {}

  @Get()
  list(
    @CurrentUser() auth: RequestAuth,
    @Query('search') search?: string,
    @Query('includeArchived') includeArchived?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.guardians.list(auth.tenantId, { search, includeArchived, page, limit });
  }

  @Get(':id')
  findOne(@CurrentUser() auth: RequestAuth, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.guardians.findOne(auth.tenantId, id);
  }

  @Post()
  create(@CurrentUser() auth: RequestAuth, @Body() dto: CreateGuardianDto) {
    return this.guardians.create(auth.tenantId, auth.userId, dto);
  }

  @Patch(':id')
  update(
    @CurrentUser() auth: RequestAuth,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateGuardianDto,
  ) {
    return this.guardians.update(auth.tenantId, auth.userId, id, dto);
  }

  @Post(':id/archive')
  archive(
    @CurrentUser() auth: RequestAuth,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body('reason') reason?: string,
  ) {
    return this.guardians.archive(auth.tenantId, auth.userId, id, reason);
  }

  @Post(':id/restore')
  restore(@CurrentUser() auth: RequestAuth, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.guardians.restore(auth.tenantId, auth.userId, id);
  }

  @Post(':id/phones')
  addPhone(
    @CurrentUser() auth: RequestAuth,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: GuardianPhoneDto,
  ) {
    return this.guardians.addPhone(auth.tenantId, auth.userId, id, dto);
  }

  @Post(':id/phones/:phoneId/primary')
  setPrimary(
    @CurrentUser() auth: RequestAuth,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('phoneId', new ParseUUIDPipe()) phoneId: string,
  ) {
    return this.guardians.setPrimaryPhone(auth.tenantId, auth.userId, id, phoneId);
  }

  @Post(':id/phones/:phoneId/archive')
  archivePhone(
    @CurrentUser() auth: RequestAuth,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('phoneId', new ParseUUIDPipe()) phoneId: string,
  ) {
    return this.guardians.archivePhone(auth.tenantId, auth.userId, id, phoneId);
  }
}
