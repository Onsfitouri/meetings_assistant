import {
  Controller,
  Post,
  Body,
  Get,
  UseGuards,
  Req,
  Res,
  Query,
  Delete,
  Injectable,
  ExecutionContext,
} from '@nestjs/common';
import { Throttle, SkipThrottle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './jwt-auth.guard';
import { UserRole } from '../users/role.enum';
import { AuthGuard } from '@nestjs/passport';
import { Request, Response } from 'express';

interface RequestWithUser extends Request {
  user: any;
}

@Injectable()
export class GoogleAuthGuard extends AuthGuard('google') {
  getAuthenticateOptions(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest();
    const referer = req.headers.referer;
    let frontendUrl = req.query.frontendUrl as string;
    if (!frontendUrl && referer) {
      try {
        frontendUrl = new URL(referer).origin;
      } catch {}
    }
    if (!frontendUrl) {
      frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3001';
    }
    return {
      scope: ['email', 'profile'],
      state: Buffer.from(JSON.stringify({ frontendUrl })).toString('base64'),
    };
  }
}

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  // ── Anti-brute-force : max 3 inscriptions par minute par IP
  @Throttle({
    short: { limit: 3, ttl: 60000 },
    medium: { limit: 3, ttl: 60000 },
  })
  @Post('register')
  register(
    @Body()
    body: {
      name: string;
      email: string;
      password: string;
      role?: UserRole;
    },
  ) {
    return this.authService.register(body);
  }

  // ── Anti-brute-force : max 5 tentatives de connexion par minute par IP
  @Throttle({
    short: { limit: 5, ttl: 60000 },
    medium: { limit: 5, ttl: 60000 },
  })
  @Post('login')
  login(
    @Body() body: { email: string; password: string },
    @Req() req: RequestWithUser,
  ) {
    const ip =
      (req.headers['x-forwarded-for'] as string)?.split(',')[0] ||
      req.socket?.remoteAddress ||
      '';
    const ua = req.headers['user-agent'] || '';
    return this.authService.login(body.email, body.password, ip, ua);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  getMe(@Req() req: RequestWithUser) {
    return req.user;
  }

  @SkipThrottle() // Redirection OAuth — pas de throttle sur les callbacks navigateur
  @Get('google')
  @UseGuards(GoogleAuthGuard)
  async googleAuth() {
    // Déclenche la redirection vers Google avec state contenant le frontendUrl
  }

  @SkipThrottle()
  @Get('google/callback')
  @UseGuards(AuthGuard('google'))
  async googleAuthRedirect(@Req() req: RequestWithUser, @Res() res: Response) {
    const { access_token } = req.user;

    let frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3001';
    if (req.query?.state) {
      try {
        const decoded = JSON.parse(
          Buffer.from(req.query.state as string, 'base64').toString('utf8'),
        );
        if (decoded.frontendUrl) {
          frontendUrl = decoded.frontendUrl;
        }
      } catch {}
    }

    return res.redirect(`${frontendUrl}/auth/callback?token=${access_token}`);
  }

  @Get('microsoft-calendar')
  async microsoftAuth(@Query('userId') userId: string, @Res() res: Response) {
    const clientId = process.env.MICROSOFT_CLIENT_ID || '';
    const redirectUri = encodeURIComponent(
      process.env.MICROSOFT_CALLBACK_URL ||
        'http://localhost:3000/auth/microsoft-calendar/callback',
    );
    const scope = encodeURIComponent(
      'offline_access user.read calendars.read OnlineMeetings.Read',
    );
    const authUrl = `https://login.microsoftonline.com/common/oauth2/v2.0/authorize?client_id=${clientId}&response_type=code&redirect_uri=${redirectUri}&response_mode=query&scope=${scope}&state=${userId}`;
    return res.redirect(authUrl);
  }

  @Get('microsoft-calendar/callback')
  async microsoftAuthCallback(
    @Query('code') code: string,
    @Query('state') state: string,
    @Res() res: Response,
  ) {
    try {
      await this.authService.saveOutlookTokens(state, code);
      return res.redirect(
        `${process.env.FRONTEND_URL || 'http://localhost:3001'}/dashboard/calendar?microsoftConnected=true`,
      );
    } catch (e) {
      console.error('Erreur lors du callback Microsoft Calendar:', e);
      return res.redirect(
        `${process.env.FRONTEND_URL || 'http://localhost:3001'}/dashboard/calendar?microsoftConnected=false&error=auth_failed`,
      );
    }
  }
  @Post('change-password')
  @UseGuards(JwtAuthGuard)
  async changePassword(
    @Req() req: RequestWithUser,
    @Body() body: { oldPassword: string; newPassword: string },
  ) {
    return this.authService.changePassword(
      req.user.id,
      body.oldPassword,
      body.newPassword,
    );
  }

  @Delete('microsoft-calendar')
  @UseGuards(JwtAuthGuard)
  async disconnectMicrosoft(@Req() req: RequestWithUser) {
    await this.authService.disconnectMicrosoftCalendar(req.user.id);
    return { success: true };
  }
}
