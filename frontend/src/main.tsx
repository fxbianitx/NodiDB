import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { syncBackendLanguage } from './app/api'
import './styles/index.css'

syncBackendLanguage()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
