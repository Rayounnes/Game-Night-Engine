import { motion } from 'motion/react'
import { Tv } from 'lucide-react'
import { MiamiBackdrop } from './MiamiBackdrop'

/** Full-screen "look at the TV" prompt shown on phones that have nothing to do. */
export function LookAtTv() {
  return (
    <main className="phone-page quiz-look-up-page">
      <MiamiBackdrop />
      <motion.section
        animate={{ opacity: 1, scale: 1 }}
        className="quiz-look-up-full"
        initial={{ opacity: 0, scale: 1.025 }}
        transition={{ duration: .3, ease: [0.22, 1, 0.36, 1] }}
      >
        <motion.div
          animate={{ y: [0, -6, 0] }}
          className="quiz-tv-icon"
          transition={{ duration: 1.4, ease: 'easeInOut', repeat: Infinity }}
        >
          <Tv aria-hidden="true" />
        </motion.div>
        <h1>Regarde la TV.</h1>
        <div className="quiz-look-up-pulse" aria-hidden="true"><i /></div>
      </motion.section>
    </main>
  )
}
