import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequestAuth } from '../../common/types/auth.types';
import { CreateStudentDto } from './dto/create-student.dto';
import { ListStudentsDto } from './dto/list-students.dto';
import { UpdateStudentDto } from './dto/update-student.dto';
import { StudentsService } from './students.service';

@ApiTags('students')
@ApiBearerAuth()
@Controller('students')
export class StudentsController {
  constructor(private readonly students: StudentsService) {}

  @Get()
  list(@CurrentUser() auth: RequestAuth, @Query() query: ListStudentsDto) {
    return this.students.list(auth.tenantId, query);
  }

  @Get(':id')
  findOne(@CurrentUser() auth: RequestAuth, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.students.findOne(auth.tenantId, id);
  }

  @Post()
  create(@CurrentUser() auth: RequestAuth, @Body() dto: CreateStudentDto) {
    return this.students.create(auth.tenantId, auth.userId, dto);
  }

  @Patch(':id')
  update(
    @CurrentUser() auth: RequestAuth,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateStudentDto,
  ) {
    return this.students.update(auth.tenantId, auth.userId, id, dto);
  }

  @Post(':id/archive')
  archive(
    @CurrentUser() auth: RequestAuth,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body('reason') reason?: string,
  ) {
    return this.students.archive(auth.tenantId, auth.userId, id, reason);
  }

  @Post(':id/restore')
  restore(@CurrentUser() auth: RequestAuth, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.students.restore(auth.tenantId, auth.userId, id);
  }
}
