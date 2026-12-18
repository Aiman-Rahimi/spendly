import {
  Utensils, ShoppingBasket, Car, House, Zap, Repeat, ShoppingBag, Film, Heart, GraduationCap, Plane, Users, Gift, CircleDot,
  Briefcase, Laptop, Undo2, TrendingUp, TrendingDown, TriangleAlert, Gauge, Flame, Search, Sparkles, Trophy, Target, Coffee,
  Calendar, Bell, Shield, PiggyBank, Wallet, Tag, type LucideIcon,
} from "lucide-react";

const MAP: Record<string, LucideIcon> = {
  utensils: Utensils, basket: ShoppingBasket, car: Car, home: House, zap: Zap, repeat: Repeat, bag: ShoppingBag, film: Film,
  heart: Heart, cap: GraduationCap, plane: Plane, users: Users, gift: Gift, dot: CircleDot, briefcase: Briefcase, laptop: Laptop,
  undo: Undo2, trend: TrendingUp, "trend-up": TrendingUp, "trend-down": TrendingDown, alert: TriangleAlert, gauge: Gauge, flame: Flame,
  search: Search, sparkles: Sparkles, trophy: Trophy, target: Target, coffee: Coffee, calendar: Calendar, bell: Bell, shield: Shield,
  piggy: PiggyBank, wallet: Wallet, tag: Tag,
};

export const ICON_CHOICES = ["tag", "utensils", "basket", "car", "home", "zap", "repeat", "bag", "film", "heart", "cap", "plane", "users", "gift", "briefcase", "laptop", "coffee", "shield", "piggy", "wallet", "target"];

export function Icon({ name, size = 16, className }: { name: string; size?: number; className?: string }) {
  const C = MAP[name] ?? CircleDot;
  return <C size={size} className={className} aria-hidden />;
}

/** A category's colour as a small dot, next to its name. */
export function CatIcon({ color }: { icon?: string; color: string; size?: number }) {
  return <span className="cat-dot" style={{ background: color }} aria-hidden />;
}

/** The first letter of a payee, as a bank app shows a merchant without a logo. The dot is its category. */
export function Monogram({ name, color, size = 36 }: { name: string; color?: string; size?: number }) {
  const letter = (name.match(/\p{L}|\p{N}/u)?.[0] ?? "·").toUpperCase();
  return (
    <span className="mono-av" style={{ width: size, height: size, fontSize: Math.round(size * 0.4) }} aria-hidden>
      {letter}
      {color && <i style={{ background: color }} />}
    </span>
  );
}
