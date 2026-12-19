import { useUi } from '../../store/ui'
import { SymbolSearch } from './SymbolSearch'
import { IndicatorsDialog } from './IndicatorsDialog'
import { IndicatorSettings } from './IndicatorSettings'
import { DrawingSettings } from './DrawingSettings'
import { AlertDialog } from './AlertDialog'
import { SettingsDialog } from './SettingsDialog'
import { IntervalDialog, LayoutsDialog, ShortcutsDialog } from './MiscDialogs'

export function Dialogs() {
  const d = useUi((s) => s.dialog)
  if (!d) return null
  switch (d.kind) {
    case 'symbol':
      return <SymbolSearch mode={d.mode} initial={d.initial} />
    case 'indicators':
      return <IndicatorsDialog />
    case 'indicatorSettings':
      return <IndicatorSettings key={d.id} id={d.id} slot={d.slot} />
    case 'drawingSettings':
      return <DrawingSettings key={d.id} id={d.id} keyName={d.key} />
    case 'alert':
      return <AlertDialog alert={d.alert} />
    case 'settings':
      return <SettingsDialog />
    case 'layouts':
      return <LayoutsDialog />
    case 'shortcuts':
      return <ShortcutsDialog />
    case 'interval':
      return <IntervalDialog initial={d.initial} />
  }
}
