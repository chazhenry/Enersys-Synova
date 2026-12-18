import React from 'react';
import ReactDOM from 'react-dom/client';
import {App} from './App';
import {applyTheme,initialTheme} from './components/ThemeToggle';
import './styles.css';
import './cabinet.css';
import './workspace.css';
applyTheme(initialTheme());
ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><App/></React.StrictMode>);
