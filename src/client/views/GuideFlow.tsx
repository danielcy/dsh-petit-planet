/**
 * The 攻略 tab's internal navigation: module home → species list → species detail.
 *
 * The panel keeps this component mounted for the whole session, so opening a
 * family, switching to 档案 and coming back lands on the same ladder with the
 * same highlighted chain. All three stages are props-in views; only the stage
 * pointer and the selected family live here.
 */

import { useCallback, useState } from 'react'
import type { ReactNode } from 'react'

import { FlowerFamilyList } from './FlowerFamilyList.js'
import { FlowerFamilyView } from './FlowerFamilyView.js'
import { GuidesHome } from './GuidesHome.js'
import { FlowerStyles } from './flower-styles.js'
import type { FlowerSnapshot } from './flower-styles.js'

type Stage = 'home' | 'list' | 'family'

export interface GuideFlowProps {
  flowers: FlowerSnapshot | null
}

export function GuideFlow({ flowers }: GuideFlowProps): ReactNode {
  const [stage, setStage] = useState<Stage>('home')
  const [familyId, setFamilyId] = useState('')

  const showList = useCallback(() => setStage('list'), [])

  const pickFamily = useCallback((id: string) => {
    setFamilyId(id)
    setStage('family')
  }, [])

  return (
    <div className="pp-flower-root pp-flower-flow">
      <FlowerStyles />
      {stage === 'home' ? <GuidesHome onOpenModule={showList} /> : null}
      {stage === 'list' ? (
        <FlowerFamilyList flowers={flowers} onPickFamily={pickFamily} />
      ) : null}
      {stage === 'family' ? (
        <FlowerFamilyView
          flowers={flowers}
          familyId={familyId}
          onBack={showList}
          onPickFamily={pickFamily}
        />
      ) : null}
    </div>
  )
}
