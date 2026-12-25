import { ApiProperty, ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequestAuth } from '../../common/types/auth.types';
import { NotesService } from './notes.service';

export class NoteBodyDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  content: string;
}

@ApiTags('notes')
@ApiBearerAuth()
@Controller()
export class NotesController {
  constructor(private readonly notes: NotesService) {}

  @Get('students/:id/notes')
  list(@CurrentUser() auth: RequestAuth, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.notes.list(auth.tenantId, id);
  }

  @Post('students/:id/notes')
  create(
    @CurrentUser() auth: RequestAuth,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: NoteBodyDto,
  ) {
    return this.notes.create(auth.tenantId, auth.userId, id, body.content);
  }

  @Patch('notes/:noteId')
  update(
    @CurrentUser() auth: RequestAuth,
    @Param('noteId', new ParseUUIDPipe()) noteId: string,
    @Body() body: NoteBodyDto,
  ) {
    return this.notes.update(auth.tenantId, auth.userId, noteId, body.content);
  }
}
