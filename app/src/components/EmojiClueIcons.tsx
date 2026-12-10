import { motion } from 'motion/react'
import {
  Castle,
  Croissant,
  Glasses,
  Heart,
  Landmark,
  Ship,
  Snowflake,
  Sun,
  TreePalm,
  Waves,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import type { EmojiGangIconId } from '../types'

const icons: Record<EmojiGangIconId, LucideIcon> = {
  ship: Ship,
  snowflake: Snowflake,
  heart: Heart,
  glasses: Glasses,
  zap: Zap,
  castle: Castle,
  croissant: Croissant,
  landmark: Landmark,
  'tree-palm': TreePalm,
  waves: Waves,
  sun: Sun,
}

const labels: Record<EmojiGangIconId, string> = {
  ship: 'bateau',
  snowflake: 'flocon de neige',
  heart: 'cœur',
  glasses: 'lunettes',
  zap: 'éclair',
  castle: 'château',
  croissant: 'croissant',
  landmark: 'monument',
  'tree-palm': 'palmier',
  waves: 'vagues',
  sun: 'soleil',
}

export function EmojiClueIcons({
  className,
  clueIcons,
}: {
  className: string
  clueIcons: EmojiGangIconId[]
}) {
  return (
    <div
      aria-label={`Indice : ${clueIcons.map((icon) => labels[icon]).join(', ')}`}
      className={className}
      role="img"
    >
      {clueIcons.map((iconId, index) => {
        const Icon = icons[iconId]
        return (
          <motion.div
            initial={{ opacity: 0, rotate: -8, scale: 0.7 }}
            animate={{ opacity: 1, rotate: 0, scale: 1 }}
            transition={{ delay: index * 0.16, type: 'spring' }}
            key={`${iconId}-${index}`}
          >
            <Icon aria-hidden="true" />
          </motion.div>
        )
      })}
    </div>
  )
}
