import {
  Injectable,
  UnauthorizedException,
  NotFoundException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { UsersService } from '../users/users.service';
import { UserRole } from '../users/role.enum';
import { ActivityLogsService } from '../activity-logs/activity-logs.service';
import {
  ActivityCategory,
  ActivityStatus,
} from '../activity-logs/activity-log.entity';
import { BruteForceService } from './brute-force.service';
import { assertPasswordComplexity } from '../common/utils/password-validator';

@Injectable()
export class AuthService {
  constructor(
    private usersService: UsersService,
    private jwtService: JwtService,
    private activityLogsService: ActivityLogsService,
    private bruteForceService: BruteForceService,
  ) {}

  async register(data: {
    name: string;
    email: string;
    password: string;
    role?: UserRole;
  }) {
    assertPasswordComplexity(data.password);
    const user = await this.usersService.create(data);
    return this.generateToken(user);
  }

  async login(
    email: string,
    password: string,
    ipAddress?: string,
    userAgent?: string,
  ) {
    const ip = ipAddress || 'unknown';

    // 1. Vérifier si l'IP est bloquée (brute-force)
    const check = await this.bruteForceService.check(ip);
    if (check.blocked) {
      await this.activityLogsService.log({
        action: 'Connexion bloquée — brute-force détecté',
        description: `IP ${ip} bloquée pendant ${check.retryAfterSeconds}s`,
        category: ActivityCategory.LOGIN,
        status: ActivityStatus.ERROR,
        userEmail: email,
        ipAddress: ip,
        userAgent,
      });
      throw new HttpException(
        {
          message:
            'Trop de tentatives de connexion. Veuillez réessayer dans 15 minutes.',
          retryAfterSeconds: check.retryAfterSeconds,
          blocked: true,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // 2. Vérifier les identifiants
    const user = await this.usersService.findByEmail(email);
    if (!user || !user.password) {
      const result = await this.bruteForceService.recordFailure(ip);
      await this.activityLogsService.log({
        action: 'Tentative de connexion échouée',
        description: result.blocked
          ? `IP bloquée après trop d'échecs (email: ${email})`
          : `Email inconnu : ${email} — ${result.attemptsLeft} tentative(s) restante(s)`,
        category: ActivityCategory.LOGIN,
        status: ActivityStatus.ERROR,
        userEmail: email,
        ipAddress: ip,
        userAgent,
      });
      throw new UnauthorizedException('Invalid credentials');
    }

    const valid = await this.usersService.validatePassword(user, password);
    if (!valid) {
      const result = await this.bruteForceService.recordFailure(ip);
      await this.activityLogsService.log({
        action: 'Tentative de connexion échouée',
        description: result.blocked
          ? `IP bloquée après trop d'échecs pour ${email}`
          : `Mot de passe incorrect pour ${email} — ${result.attemptsLeft} tentative(s) restante(s)`,
        category: ActivityCategory.LOGIN,
        status: ActivityStatus.ERROR,
        userId: user.id,
        userEmail: user.email,
        userName: user.name,
        ipAddress: ip,
        userAgent,
      });
      throw new UnauthorizedException('Invalid credentials');
    }

    // 3. Succès — reset du compteur + log
    await this.bruteForceService.reset(ip);
    await this.activityLogsService.log({
      action: 'Connexion utilisateur',
      description: `Connexion réussie`,
      category: ActivityCategory.LOGIN,
      status: ActivityStatus.SUCCESS,
      userId: user.id,
      userEmail: user.email,
      userName: user.name,
      ipAddress: ip,
      userAgent,
    });
    return this.generateToken(user);
  }

  generateToken(user: any) {
    const payload = { sub: user.id, email: user.email, role: user.role };
    return {
      access_token: this.jwtService.sign(payload),
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        department: user.department,
      },
    };
  }

  async validateOAuthLogin(profile: any): Promise<any> {
    const { googleId, email, firstName, lastName, picture } = profile;

    // 1. Chercher par Google ID
    let user = await this.usersService.findByGoogleId(googleId);
    if (user) {
      return this.generateToken(user); // On utilise generateToken, pas login
    }

    // 2. Chercher par Email (pour lier les comptes)
    user = await this.usersService.findByEmail(email);
    if (user) {
      user.googleId = googleId;
      user.avatar = picture;
      await this.usersService.update(user.id, { googleId, avatar: picture });
      return this.generateToken(user);
    }

    // 3. Créer un nouvel utilisateur
    const newUser = await this.usersService.create({
      name: `${firstName} ${lastName}`,
      email: email,
      googleId: googleId,
      avatar: picture,
      role: UserRole.EMPLOYEE,
      password: '', // Mot de passe vide pour OAuth
    });

    return this.generateToken(newUser);
  }
  async changePassword(
    userId: string,
    oldPassword: string,
    newPassword: string,
  ) {
    assertPasswordComplexity(newPassword);
    const user = await this.usersService.findById(userId);
    if (!user) throw new NotFoundException('User not found');

    // Vérifier l'ancien mot de passe
    const valid = await this.usersService.validatePassword(user, oldPassword);
    if (!valid)
      throw new UnauthorizedException('Ancien mot de passe incorrect');

    // Hasher et sauvegarder le nouveau
    const hashed = await bcrypt.hash(newPassword, 10);
    await this.usersService.update(userId, { password: hashed });
    return { message: 'Password changed successfully' };
  }

  async saveOutlookTokens(userId: string, code: string): Promise<void> {
    try {
      const redirectUri =
        process.env.MICROSOFT_CALLBACK_URL ||
        'http://localhost:3000/auth/microsoft-calendar/callback';
      const response = await fetch(
        'https://login.microsoftonline.com/common/oauth2/v2.0/token',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            client_id: process.env.MICROSOFT_CLIENT_ID || '',
            client_secret: process.env.MICROSOFT_CLIENT_SECRET || '',
            code,
            redirect_uri: redirectUri,
            grant_type: 'authorization_code',
          }),
        },
      );

      const data: any = await response.json();
      if (data.access_token) {
        await this.usersService.update(userId, {
          outlookAccessToken: data.access_token,
          outlookRefreshToken: data.refresh_token,
          outlookExpiresAt: new Date(Date.now() + data.expires_in * 1000),
        });
      } else {
        console.error('Failed to exchange Outlook auth code:', data);
        throw new Error('Exchange failed');
      }
    } catch (e) {
      console.error('Error during Outlook token exchange:', e);
      throw e;
    }
  }

  async disconnectMicrosoftCalendar(userId: string): Promise<void> {
    await this.usersService.clearOutlookTokens(userId);
  }
}
