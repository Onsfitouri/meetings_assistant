import { Injectable, UnauthorizedException, NotFoundException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { UsersService } from '../users/users.service';
import { UserRole } from '../users/role.enum';

@Injectable()
export class AuthService {
  constructor(
    private usersService: UsersService,
    private jwtService: JwtService,
  ) { }

  async register(data: {
    name: string;
    email: string;
    password: string;
    role?: UserRole;
  }) {
    const user = await this.usersService.create(data);
    return this.generateToken(user);
  }

  async login(email: string, password: string) {
    const user = await this.usersService.findByEmail(email);
    if (!user || !user.password) throw new UnauthorizedException('Invalid credentials');
    const valid = await this.usersService.validatePassword(user, password);
    if (!valid) throw new UnauthorizedException('Invalid credentials');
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
    async changePassword(userId: string, oldPassword: string, newPassword: string) {
    const user = await this.usersService.findById(userId);
    if (!user) throw new NotFoundException('User not found');

    // Vérifier l'ancien mot de passe
    const valid = await this.usersService.validatePassword(user, oldPassword);
    if (!valid) throw new UnauthorizedException('Ancien mot de passe incorrect');

    // Hasher et sauvegarder le nouveau
    const hashed = await bcrypt.hash(newPassword, 10);
    await this.usersService.update(userId, { password: hashed });
    return { message: 'Password changed successfully' };
  }

  async saveOutlookTokens(userId: string, code: string): Promise<void> {
    try {
      const redirectUri = process.env.MICROSOFT_CALLBACK_URL || 'http://localhost:3000/auth/microsoft-calendar/callback';
      const response = await fetch('https://login.microsoftonline.com/common/oauth2/v2.0/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: process.env.MICROSOFT_CLIENT_ID || '',
          client_secret: process.env.MICROSOFT_CLIENT_SECRET || '',
          code,
          redirect_uri: redirectUri,
          grant_type: 'authorization_code',
        }),
      });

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
}