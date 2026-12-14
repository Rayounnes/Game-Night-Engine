import { motion } from 'motion/react'

export function EmojiClueIcons({
  className,
  emojis,
}: {
  className: string
  emojis: string
}) {
  const groups = emojis.trim().split(/\s+/u).filter(Boolean)

  return (
    <div aria-label={`Indice : ${emojis}`} className={className} role="img">
      {groups.map((group, index) => (
        <motion.span
          initial={{ opacity: 0, rotate: -8, scale: 0.7 }}
          animate={{ opacity: 1, rotate: 0, scale: 1 }}
          transition={{ delay: index * 0.16, type: 'spring' }}
          key={`${group}-${index}`}
        >
          {group}
        </motion.span>
      ))}
    </div>
  )
}
