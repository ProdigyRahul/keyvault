/**
 * Password Strength Meter Component
 * Displays real-time password strength feedback with progress bar and label
 */

import { Progress } from '@/components/ui/progress';
import { calculatePasswordStrength } from '@/lib/crypto/utils';

interface PasswordStrengthMeterProps {
  password: string;
}

export function PasswordStrengthMeter({ password }: PasswordStrengthMeterProps) {
  // Don't show meter if password is empty
  if (!password) return null;

  const { score, label, color } = calculatePasswordStrength(password);

  // Determine progress bar color class
  const progressColorClass =
    label === 'Weak'
      ? '[&>div]:bg-destructive'
      : label === 'Medium'
        ? '[&>div]:bg-orange-500'
        : '[&>div]:bg-green-500';

  return (
    <div className="space-y-2">
      <Progress value={score} className={`h-2 ${progressColorClass}`} />
      <p className="text-sm text-muted-foreground">
        Password strength: <span className={`font-semibold ${color}`}>{label}</span>
      </p>
    </div>
  );
}
