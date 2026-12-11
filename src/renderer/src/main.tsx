import { createRoot } from 'react-dom/client'
import App from './App'
import './styles.css'
import { initializePreferences } from './preferences'
import { useEditor } from './store'
import { createDocument } from '../../core/document'

void initializePreferences().then(() => {
  // Only the new, empty document takes locale-aware default names.
  // Opened projects and user-entered names are never translated.
  useEditor.getState().initialize(createDocument())
  createRoot(document.getElementById('root')!).render(<App />)
})
