import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import './index.css'
import App from './App.tsx'

registerSW({ immediate: true })

// o Safari do iPhone ignora user-scalable=no: o gesto de pinça é barrado aqui
for (const evento of ['gesturestart', 'gesturechange']) document.addEventListener(evento, (e) => e.preventDefault(), { passive: false })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
