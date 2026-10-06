import { BadRequestException } from '@nestjs/common';

export interface PasswordValidationResult {
  isValid: boolean;
  errors: string[];
}

export function validatePasswordComplexity(password: string): PasswordValidationResult {
  const errors: string[] = [];

  if (!password || password.length < 8) {
    errors.push('Le mot de passe doit contenir au moins 8 caractères.');
  }
  if (!/[A-Z]/.test(password || '')) {
    errors.push('Le mot de passe doit contenir au moins une lettre majuscule.');
  }
  if (!/[a-z]/.test(password || '')) {
    errors.push('Le mot de passe doit contenir au moins une lettre minuscule.');
  }
  if (!/[0-9]/.test(password || '')) {
    errors.push('Le mot de passe doit contenir au moins un chiffre.');
  }
  if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?~`]/.test(password || '')) {
    errors.push('Le mot de passe doit contenir au moins un caractère spécial (!@#$%^&*...).');
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
}

export function assertPasswordComplexity(password: string): void {
  const result = validatePasswordComplexity(password);
  if (!result.isValid) {
    throw new BadRequestException(result.errors.join(' '));
  }
}
