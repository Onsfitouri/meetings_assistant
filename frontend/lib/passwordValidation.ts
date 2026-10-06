export interface PasswordCriteria {
  minLength: boolean;
  hasUpper: boolean;
  hasLower: boolean;
  hasNumber: boolean;
  hasSpecial: boolean;
}

export interface PasswordStrengthResult {
  score: number; // 0 to 5
  label: string;
  color: string;
  criteria: PasswordCriteria;
  isValid: boolean;
}

export function checkPasswordCriteria(password: string): PasswordCriteria {
  const pwd = password || '';
  return {
    minLength: pwd.length >= 8,
    hasUpper: /[A-Z]/.test(pwd),
    hasLower: /[a-z]/.test(pwd),
    hasNumber: /[0-9]/.test(pwd),
    hasSpecial: /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?~`]/.test(pwd),
  };
}

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const criteria = checkPasswordCriteria(password);
  const criteriaList = [
    criteria.minLength,
    criteria.hasUpper,
    criteria.hasLower,
    criteria.hasNumber,
    criteria.hasSpecial,
  ];

  const score = criteriaList.filter(Boolean).length;
  const isValid = score === 5;

  let label = 'Très faible';
  let color = '#ef4444'; // red

  if (!password) {
    label = 'Vide';
    color = '#94a3b8';
  } else if (score === 1 || score === 2) {
    label = 'Faible';
    color = '#f97316'; // orange
  } else if (score === 3) {
    label = 'Moyen';
    color = '#eab308'; // yellow
  } else if (score === 4) {
    label = 'Bon';
    color = '#3b82f6'; // blue
  } else if (score === 5) {
    label = 'Fort & Sécurisé';
    color = '#10b981'; // green
  }

  return {
    score,
    label,
    color,
    criteria,
    isValid,
  };
}
