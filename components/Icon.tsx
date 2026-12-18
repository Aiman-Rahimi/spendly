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

/** A category's icon on a soft tile of its own colour. */
export function CatIcon({ icon, color, size = 34 }: { icon: string; color: string; size?: number }) {
  return (
    <span className="cat-icon" style={{ width: size, height: size, color, background: `color-mix(in srgb, ${color} 13%, transparent)` }}>
      <Icon name={icon} size={Math.round(size * 0.47)} />
    </span>
  );
}
