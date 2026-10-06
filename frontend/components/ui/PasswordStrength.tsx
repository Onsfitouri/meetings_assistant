'use client';

import React from 'react';
import { Check, X } from 'lucide-react';
import { evaluatePasswordStrength } from '@/lib/passwordValidation';

interface PasswordStrengthProps {
  password: string;
  showCriteria?: boolean;
}

export default function PasswordStrength({ password, showCriteria = true }: PasswordStrengthProps) {
  if (!password) return null;

  const { score, label, color, criteria, isValid } = evaluatePasswordStrength(password);

  const criteriaItems = [
    { label: 'Au moins 8 caractères', met: criteria.minLength },
    { label: 'Une lettre majuscule (A-Z)', met: criteria.hasUpper },
    { label: 'Une lettre minuscule (a-z)', met: criteria.hasLower },
    { label: 'Un chiffre (0-9)', met: criteria.hasNumber },
    { label: 'Un caractère spécial (!@#$%...)', met: criteria.hasSpecial },
  ];

  return (
    <div className="space-y-2 mt-2 text-xs">
      {/* Strength Bar */}
      <div className="flex items-center justify-between text-xs font-semibold mb-1">
        <span className="text-gray-500">Complexité du mot de passe :</span>
        <span style={{ color }}>{label}</span>
      </div>

      <div className="grid grid-cols-5 gap-1.5 h-1.5 w-full">
        {[1, 2, 3, 4, 5].map((level) => (
          <div
            key={level}
            className="rounded-full transition-all duration-300"
            style={{
              backgroundColor: score >= level ? color : '#e2e8f0',
            }}
          />
        ))}
      </div>

      {/* Criteria Checklist */}
      {showCriteria && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-2 text-[11.5px]">
          {criteriaItems.map((item, index) => (
            <div
              key={index}
              className={`flex items-center gap-1.5 transition-colors duration-200 ${
                item.met ? 'text-emerald-600 font-medium' : 'text-gray-400'
              }`}
            >
              <div
                className={`w-3.5 h-3.5 rounded-full flex items-center justify-center flex-shrink-0 ${
                  item.met ? 'bg-emerald-100 text-emerald-600' : 'bg-gray-100 text-gray-400'
                }`}
              >
                {item.met ? <Check size={10} strokeWidth={3} /> : <X size={10} strokeWidth={2.5} />}
              </div>
              <span>{item.label}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
