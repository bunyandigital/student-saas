import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequestAuth } from '../../common/types/auth.types';
import { ClassGroupsService } from './class-groups.service';
import { CreateClassGroupDto, UpdateClassGroupDto } from './dto/class-group.dto';

@ApiTags('class-groups')
@ApiBearerAuth()
@Controller('class-groups')
export class ClassGroupsController {
  constructor(private readonly groups: ClassGroupsService) {}

  @Get()
  list(
    @CurrentUser() auth: RequestAuth,
    @Query('search') search?: string,
    @Query('includeArchived') includeArchived?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.groups.list(auth.tenantId, { search, includeArchived, page, limit });
  }

  @Get(':id')
  findOne(@CurrentUser() auth: RequestAuth, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.groups.findOne(auth.tenantId, id);
  }

  @Post()
  create(@CurrentUser() auth: RequestAuth, @Body() dto: CreateClassGroupDto) {
    return this.groups.create(auth.tenantId, auth.userId, dto);
  }

  @Patch(':id')
  update(
    @CurrentUser() auth: RequestAuth,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateClassGroupDto,
  ) {
    return this.groups.update(auth.tenantId, auth.userId, id, dto);
  }

  @Post(':id/archive')
  archive(
    @CurrentUser() auth: RequestAuth,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body('reason') reason?: string,
  ) {
    return this.groups.archive(auth.tenantId, auth.userId, id, reason);
  }

  @Post(':id/restore')
  restore(@CurrentUser() auth: RequestAuth, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.groups.restore(auth.tenantId, auth.userId, id);
  }
}
