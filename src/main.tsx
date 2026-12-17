import { createRoot } from 'react-dom/client'
import 'leaflet/dist/leaflet.css'
import '@fontsource/barlow-condensed/latin-800-italic.css'
import './style.css'
import { App } from './App'

createRoot(document.getElementById('root')!).render(<App />)
