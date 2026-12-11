import { useEffect, useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, Check, Copy, Plus, RotateCcw, Save, Settings2, Trash2, X } from 'lucide-react'
import { io, type Socket } from 'socket.io-client'

const segmentLabels: Record<string, string> = {
  quiz: 'Vice Quiz',
  'emoji-films': 'Emoji Gang · Films',
  street: 'Street Scramble',
  'emoji-places': 'Emoji Gang · Lieux',
  price: 'Vice Price',
  'emoji-people': 'Emoji Gang · Personnes célèbres',
  wanted: 'Most Wanted',
  'emoji-songs': 'Emoji Gang · Chansons',
  heist: 'The Heist',
  'emoji-memes': 'Emoji Gang · Mèmes',
  fm: 'Vice FM',
}

const ruleCards = [
  { key: 'quiz', scoreFields: ['base', 'speedBonus'] },
  { key: 'emoji', scoreFields: ['base', 'speedBonus'], transition: true },
  { key: 'street', scoreFields: ['base', 'speedBonus'], transition: true },
  { key: 'price', scoreFields: ['exact', 'first', 'second'], transition: true },
  { key: 'wanted', scoreFields: ['base', 'speedBonus'], transition: true },
  { key: 'heist', scoreFields: ['pointsPerWord'], transition: true },
  { key: 'fm', scoreFields: ['base', 'speedBonus'], transition: true },
] as const

const scoreLabels: Record<string, string> = {
  base: 'Points de base',
  speedBonus: 'Bonus de vitesse',
  exact: 'Prix exact',
  first: 'Meilleur prix',
  second: 'Deuxième prix',
  pointsPerWord: 'Points par mot',
}

type AdminConfig = Record<string, any>
type AdminResult =
  | { ok: true; config: AdminConfig }
  | { ok: false; errors: string[] }

export function AdminPage() {
  const socket = useMemo<Socket>(
    () => io({ autoConnect: false, auth: { role: 'admin' } }),
    [],
  )
  const [connected, setConnected] = useState(false)
  const [config, setConfig] = useState<AdminConfig | null>(null)
  const [savedConfig, setSavedConfig] = useState<AdminConfig | null>(null)
  const [jsonText, setJsonText] = useState('')
  const [errors, setErrors] = useState<string[]>([])
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const onConnect = () => {
      setConnected(true)
      socket.emit('admin:get-config', (result: AdminResult) => {
        if (result.ok) loadConfig(result.config)
        else setErrors(result.errors)
      })
    }
    const onDisconnect = () => setConnected(false)
    const onConfig = (nextConfig: AdminConfig) => loadConfig(nextConfig)
    socket.on('connect', onConnect)
    socket.on('disconnect', onDisconnect)
    socket.on('admin:config', onConfig)
    socket.connect()
    return () => {
      socket.off('connect', onConnect)
      socket.off('disconnect', onDisconnect)
      socket.off('admin:config', onConfig)
      socket.disconnect()
    }
  }, [socket])

  function loadConfig(nextConfig: AdminConfig) {
    const copy = structuredClone(nextConfig)
    setConfig(copy)
    setSavedConfig(structuredClone(copy))
    setJsonText(JSON.stringify(copy, null, 2))
    setErrors([])
  }

  function updateConfig(updater: (draft: AdminConfig) => void) {
    if (!config) return
    const draft = structuredClone(config)
    updater(draft)
    setConfig(draft)
    setJsonText(JSON.stringify(draft, null, 2))
    setErrors([])
    setNotice('')
  }

  function updateText(path: string[], value: string) {
    updateConfig((draft) => setAtPath(draft, path, value))
  }

  function updateNumber(path: string[], value: string, factor = 1) {
    const parsed = Number(value)
    if (!Number.isFinite(parsed)) return
    updateConfig((draft) => setAtPath(draft, path, Math.round(parsed * factor)))
  }

  function moveSegment(index: number, offset: -1 | 1) {
    updateConfig((draft) => {
      const target = index + offset
      if (target < 0 || target >= draft.sequence.length) return
      if (draft.sequence[index] === 'quiz' || draft.sequence[index] === 'fm') return
      if (draft.sequence[target] === 'quiz' || draft.sequence[target] === 'fm') return
      const [segment] = draft.sequence.splice(index, 1)
      draft.sequence.splice(target, 0, segment)
    })
  }

  function removeSegment(index: number) {
    updateConfig((draft) => {
      const segment = draft.sequence[index]
      if (segment === 'quiz' || segment === 'fm') return
      draft.sequence.splice(index, 1)
    })
  }

  function addSegment(segment: string) {
    updateConfig((draft) => {
      if (draft.sequence.includes(segment)) return
      draft.sequence.splice(draft.sequence.length - 1, 0, segment)
    })
  }

  function addQuizQuestion() {
    updateConfig((draft) => {
      draft.games.quiz.questions.push({
        id: `question-${crypto.randomUUID()}`,
        prompt: 'Nouvelle question',
        options: ['Réponse A', 'Réponse B', 'Réponse C', 'Réponse D'],
        correctIndex: 0,
      })
    })
  }

  function duplicateQuizQuestion(index: number) {
    updateConfig((draft) => {
      const copy = structuredClone(draft.games.quiz.questions[index])
      copy.id = `question-${crypto.randomUUID()}`
      draft.games.quiz.questions.splice(index + 1, 0, copy)
    })
  }

  function removeQuizQuestion(index: number) {
    updateConfig((draft) => {
      if (draft.games.quiz.questions.length <= 1) return
      draft.games.quiz.questions.splice(index, 1)
    })
  }

  function moveQuizQuestion(index: number, offset: -1 | 1) {
    updateConfig((draft) => {
      const questions = draft.games.quiz.questions
      const target = index + offset
      if (target < 0 || target >= questions.length) return
      const [question] = questions.splice(index, 1)
      questions.splice(target, 0, question)
    })
  }

  function updateQuizQuestion(index: number, field: string, value: unknown) {
    updateConfig((draft) => {
      draft.games.quiz.questions[index][field] = value
    })
  }

  function updateQuizOption(questionIndex: number, optionIndex: number, value: string) {
    updateConfig((draft) => {
      draft.games.quiz.questions[questionIndex].options[optionIndex] = value
    })
  }

  function applyJson() {
    try {
      const parsed = JSON.parse(jsonText) as AdminConfig
      setConfig(parsed)
      setErrors([])
      setNotice('JSON appliqué au brouillon. Enregistre pour le rendre actif.')
    } catch (error) {
      setErrors([`JSON invalide : ${String(error)}`])
    }
  }

  function save() {
    if (!config || !savedConfig || saving) return
    setSaving(true)
    setErrors([])
    socket.emit(
      'admin:save-config',
      { config, expectedRevision: savedConfig.revision },
      (result: AdminResult) => {
        setSaving(false)
        if (!result.ok) {
          setErrors(result.errors)
          return
        }
        loadConfig(result.config)
        setNotice('Configuration enregistrée localement.')
      },
    )
  }

  function reload() {
    socket.emit('admin:get-config', (result: AdminResult) => {
      if (result.ok) {
        loadConfig(result.config)
        setNotice('Brouillon annulé.')
      } else {
        setErrors(result.errors)
      }
    })
  }

  function resetDefaults() {
    if (!savedConfig || !window.confirm('Restaurer toute la configuration d’origine ?')) return
    socket.emit('admin:reset-config', savedConfig.revision, (result: AdminResult) => {
      if (result.ok) {
        loadConfig(result.config)
        setNotice('Configuration d’origine restaurée.')
      } else {
        setErrors(result.errors)
      }
    })
  }

  if (!config || !savedConfig) {
    return (
      <main className="admin-page">
        <div className="admin-loading">Chargement de la configuration…</div>
      </main>
    )
  }

  const dirty = JSON.stringify(config) !== JSON.stringify(savedConfig)
  const missingSegments = Object.keys(segmentLabels)
    .filter((segment) => !config.sequence.includes(segment))

  return (
    <main className="admin-page">
      <header className="admin-header">
        <div>
          <p className="eyebrow">CONSOLE HÔTE · LOCAL UNIQUEMENT</p>
          <h1>Éditeur de la soirée</h1>
        </div>
        <div className="admin-header-actions">
          <span className={`admin-connection ${connected ? 'is-live' : ''}`}>
            {connected ? 'Connecté' : 'Déconnecté'}
          </span>
          <a className="secondary-button" href="/host">Retour à l’hôte</a>
        </div>
      </header>

      <div className="admin-toolbar">
        <span>Révision {savedConfig.revision}</span>
        {dirty && <strong>Modifications non enregistrées</strong>}
        <button className="secondary-button" disabled={!dirty} onClick={reload} type="button">
          <X size={17} /> Annuler
        </button>
        <button className="primary-button" disabled={!dirty || saving || !connected} onClick={save} type="button">
          <Save size={17} /> {saving ? 'Enregistrement…' : 'Enregistrer'}
        </button>
      </div>

      {notice && <p className="admin-notice"><Check size={18} /> {notice}</p>}
      {errors.length > 0 && (
        <section className="admin-errors" role="alert">
          <strong>La configuration n’a pas été enregistrée.</strong>
          <ul>{errors.map((error) => <li key={error}>{error}</li>)}</ul>
        </section>
      )}

      <section className="admin-section">
        <div className="admin-section-heading">
          <div><span>01</span><h2>Soirée et équipes</h2></div>
          <p>Ces valeurs apparaissent sur tous les écrans.</p>
        </div>
        <div className="admin-fields-grid">
          <label><span>Nom de la soirée</span><input value={config.event.title} onChange={(event) => updateText(['event', 'title'], event.target.value)} /></label>
          <label><span>Date</span><input type="date" value={config.event.date} onChange={(event) => updateText(['event', 'date'], event.target.value)} /></label>
          <label><span>Code de salle</span><input maxLength={8} value={config.event.roomCode} onChange={(event) => updateText(['event', 'roomCode'], event.target.value.toUpperCase())} /></label>
          <label><span>Équipe rose</span><input value={config.teams.pink.name} onChange={(event) => updateText(['teams', 'pink', 'name'], event.target.value)} /></label>
          <label><span>Équipe cyan</span><input value={config.teams.cyan.name} onChange={(event) => updateText(['teams', 'cyan', 'name'], event.target.value)} /></label>
        </div>
      </section>

      <section className="admin-section">
        <div className="admin-section-heading">
          <div><span>02</span><h2>Ordre de la soirée</h2></div>
          <p>{config.games.quiz.name} reste premier. {config.games.fm.name} reste dernier.</p>
        </div>
        <div className="admin-sequence">
          {config.sequence.map((segment: string, index: number) => (
            <div className="admin-segment" key={segment}>
              <b>{index + 1}</b>
              <strong>{segmentDisplayName(config, segment)}</strong>
              <div>
                <button aria-label="Monter" disabled={index <= 1 || segment === 'quiz' || segment === 'fm'} onClick={() => moveSegment(index, -1)} type="button"><ArrowUp /></button>
                <button aria-label="Descendre" disabled={index >= config.sequence.length - 2 || segment === 'quiz' || segment === 'fm'} onClick={() => moveSegment(index, 1)} type="button"><ArrowDown /></button>
                <button aria-label="Retirer" disabled={segment === 'quiz' || segment === 'fm'} onClick={() => removeSegment(index)} type="button"><X /></button>
              </div>
            </div>
          ))}
        </div>
        {missingSegments.length > 0 && (
          <div className="admin-add-segments">
            <span>Ajouter :</span>
            {missingSegments.map((segment) => (
              <button key={segment} onClick={() => addSegment(segment)} type="button">+ {segmentDisplayName(config, segment)}</button>
            ))}
          </div>
        )}
      </section>

      <section className="admin-section">
        <div className="admin-section-heading">
          <div><span>03</span><h2>Temps et points</h2></div>
          <p>Les changements prennent effet au prochain démarrage.</p>
        </div>
        <div className="admin-rules-grid">
          {ruleCards.map((card) => {
            const game = config.games[card.key]
            return (
              <article className="admin-rule-card" key={card.key}>
                <h3>{game.name}</h3>
                <label className="admin-game-name"><span>Nom du jeu</span><input maxLength={40} value={game.name} onChange={(event) => updateText(['games', card.key, 'name'], event.target.value)} /></label>
                <label><span>Temps de réponse</span><div><input min="3" max="300" type="number" value={game.durationMs / 1000} onChange={(event) => updateNumber(['games', card.key, 'durationMs'], event.target.value, 1000)} /><em>sec</em></div></label>
                {'transition' in card && card.transition && <label><span>Transition</span><div><input min="0" max="15" type="number" value={game.transitionMs / 1000} onChange={(event) => updateNumber(['games', card.key, 'transitionMs'], event.target.value, 1000)} /><em>sec</em></div></label>}
                {card.scoreFields.map((field) => (
                  <label key={field}><span>{scoreLabels[field]}</span><div><input min="0" max="10000" type="number" value={field === 'pointsPerWord' ? game[field] : game.scoring[field]} onChange={(event) => updateNumber(field === 'pointsPerWord' ? ['games', card.key, field] : ['games', card.key, 'scoring', field], event.target.value)} /><em>pts</em></div></label>
                ))}
                {card.key === 'heist' && (
                  <>
                    <label><span>Manches</span><div><input min="2" max="20" type="number" value={game.turns} onChange={(event) => updateNumber(['games', 'heist', 'turns'], event.target.value)} /></div></label>
                    <label><span>Mots par manche</span><div><input min="1" max="50" type="number" value={game.wordsPerTurn} onChange={(event) => updateNumber(['games', 'heist', 'wordsPerTurn'], event.target.value)} /></div></label>
                  </>
                )}
              </article>
            )
          })}
        </div>
      </section>

      <section className="admin-section">
        <div className="admin-section-heading">
          <div><span>04</span><h2>Questions du Quiz</h2></div>
          <button className="primary-button admin-add-question" onClick={addQuizQuestion} type="button"><Plus size={17} /> Ajouter une question</button>
        </div>
        <div className="admin-question-list">
          {config.games.quiz.questions.map((question: AdminConfig, questionIndex: number) => (
            <article className="admin-question-card" key={question.id}>
              <div className="admin-question-toolbar">
                <strong>Question {questionIndex + 1}</strong>
                <div>
                  <button aria-label="Monter" disabled={questionIndex === 0} onClick={() => moveQuizQuestion(questionIndex, -1)} type="button"><ArrowUp /></button>
                  <button aria-label="Descendre" disabled={questionIndex === config.games.quiz.questions.length - 1} onClick={() => moveQuizQuestion(questionIndex, 1)} type="button"><ArrowDown /></button>
                  <button aria-label="Dupliquer" onClick={() => duplicateQuizQuestion(questionIndex)} type="button"><Copy /></button>
                  <button aria-label="Supprimer" disabled={config.games.quiz.questions.length <= 1} onClick={() => removeQuizQuestion(questionIndex)} type="button"><Trash2 /></button>
                </div>
              </div>
              <label className="admin-question-prompt"><span>Question</span><textarea maxLength={500} value={question.prompt} onChange={(event) => updateQuizQuestion(questionIndex, 'prompt', event.target.value)} /></label>
              <fieldset className="admin-options-editor">
                <legend>Réponses</legend>
                {question.options.map((option: string, optionIndex: number) => (
                  <label className={question.correctIndex === optionIndex ? 'is-correct' : ''} key={optionIndex}>
                    <input checked={question.correctIndex === optionIndex} name={`correct-${question.id}`} onChange={() => updateQuizQuestion(questionIndex, 'correctIndex', optionIndex)} type="radio" />
                    <span>{String.fromCharCode(65 + optionIndex)}</span>
                    <input maxLength={200} value={option} onChange={(event) => updateQuizOption(questionIndex, optionIndex, event.target.value)} />
                    {question.correctIndex === optionIndex && <Check aria-label="Bonne réponse" />}
                  </label>
                ))}
              </fieldset>
            </article>
          ))}
        </div>
      </section>

      <section className="admin-section admin-advanced-section">
        <div className="admin-section-heading">
          <div><span>05</span><h2>Contenu avancé</h2></div>
          <p>Questions, réponses, manches, mots, images et pistes audio.</p>
        </div>
        <details>
          <summary><Settings2 size={18} /> Ouvrir l’éditeur JSON complet</summary>
          <p>Modifie les listes. Le serveur vérifiera chaque valeur.</p>
          <textarea spellCheck={false} value={jsonText} onChange={(event) => setJsonText(event.target.value)} />
          <button className="secondary-button" onClick={applyJson} type="button">Appliquer le JSON au brouillon</button>
        </details>
      </section>

      <footer className="admin-footer">
        <button className="danger-button" onClick={resetDefaults} type="button">
          <RotateCcw size={17} /> Restaurer la configuration d’origine
        </button>
        <p>Chaque sauvegarde crée une copie locale automatique.</p>
      </footer>
    </main>
  )
}

function segmentDisplayName(config: AdminConfig, segment: string): string {
  const emojiTopic = segment.startsWith('emoji-') ? segment.slice(6) : null
  if (emojiTopic) {
    const topic = config.games.emoji.topics[emojiTopic]
    return `${config.games.emoji.name} · ${topic?.label ?? emojiTopic}`
  }
  const gameKey: Record<string, string> = {
    quiz: 'quiz',
    street: 'street',
    price: 'price',
    wanted: 'wanted',
    heist: 'heist',
    fm: 'fm',
  }
  return config.games[gameKey[segment]]?.name ?? segmentLabels[segment] ?? segment
}

function setAtPath(target: AdminConfig, path: string[], value: unknown) {
  let cursor = target
  for (const key of path.slice(0, -1)) cursor = cursor[key]
  cursor[path.at(-1)!] = value
}
