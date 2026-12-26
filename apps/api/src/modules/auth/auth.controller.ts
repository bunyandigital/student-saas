import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { RateLimit } from '../../common/decorators/rate-limit.decorator';
import { RequestAuth } from '../../common/types/auth.types';
import { AuthService } from './auth.service';
import { ChangePasswordDto } from './dto/change-password.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @RateLimit({ limit: 5, windowMs: 60 * 60 * 1000 })
  @Post('register')
  register(@Body() dto: RegisterDto) {
    return this.auth.register(dto);
  }

  @Public()
  @RateLimit({ limit: 10, windowMs: 15 * 60 * 1000, byEmail: true })
  @Post('login')
  login(@Body() dto: LoginDto) {
    return this.auth.login(dto);
  }

  @Public()
  @RateLimit({ limit: 5, windowMs: 15 * 60 * 1000 })
  @Post('super/login')
  superLogin(@Body() dto: LoginDto) {
    return this.auth.superLogin(dto);
  }

  @ApiBearerAuth()
  @Get('me')
  me(@CurrentUser() auth: RequestAuth) {
    return this.auth.me(auth.userId);
  }

  @ApiBearerAuth()
  @Post('change-password')
  changePassword(@CurrentUser() auth: RequestAuth, @Body() dto: ChangePasswordDto) {
    return this.auth.changePassword(auth.userId, dto);
  }
}
