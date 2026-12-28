import { render } from 'preact';
import { App } from './ui/App.tsx';
import './ui/estilo.css';
import { protegerToques } from './ui/toques.ts';

const raiz = document.getElementById('app')!;
protegerToques(raiz);
render(<App />, raiz);
