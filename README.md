<!--
  Lexis AI - Real-time Sign Language Recognition & Bidirectional Communication in the Browser
  Repository: https://github.com/cleissonbarbosa/lexis-ai
-->
# Lexis AI

<p align="center" style="display: block; margin-top: 20px;">
    <picture>
        <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/cleissonbarbosa/lexis-ai/refs/heads/main/assets/img/logo-hand-only-dark-mode.svg" width="150" alt="Lexis AI Logo">
        <img src="https://raw.githubusercontent.com/cleissonbarbosa/lexis-ai/refs/heads/main/assets/img/logo-hand-only.svg" alt="Lexis AI Logo" width="250" />
    </picture>
</p>

<p align="center" style="display: block; margin-top: 10px; font-size: 1.2em; color: #555;">
    <a href="https://github.com/cleissonbarbosa/lexis-ai/actions/workflows/deploy-pages.yml?branch=main"><img src="https://img.shields.io/github/actions/workflow/status/cleissonbarbosa/lexis-ai/deploy-pages.yml?branch=main&style=for-the-badge" alt="CI status"></a>
    <a href="https://github.com/cleissonbarbosa/lexis-ai/blob/main/LICENSE"><img src="https://img.shields.io/github/license/cleissonbarbosa/lexis-ai?style=for-the-badge" alt="License"></a>
    <a href="https://github.com/cleissonbarbosa/lexis-ai/issues"><img src="https://img.shields.io/github/issues/cleissonbarbosa/lexis-ai?style=for-the-badge" alt="Issues"></a>
    <a href="https://github.com/cleissonbarbosa/lexis-ai/stargazers"><img src="https://img.shields.io/github/stars/cleissonbarbosa/lexis-ai?style=for-the-badge" alt="Stars"></a>
</p>

<div><strong>Lexis AI</strong> reconhece língua de sinais em tempo real e oferece comunicação bidirecional (Sinal ↔ Texto/Voz), modo prática interativo e suporte offline PWA — rodando 100% no navegador.</div>

---

## Principais Recursos

- **100% no navegador e PWA Offline:** Service Worker com cache local; nenhum vídeo é enviado a servidores.
- **Rastreamento Moderno de Mãos:** Usa `@mediapipe/tasks-vision` (`HandLandmarker` com GPU/WebGL) com fallback automático para `@mediapipe/hands`.
- **Classificador Normalizado por Escala e Orientação:** Distâncias normalizadas por `palmScale`, uso real de `multiHandedness`, detecção de letras dinâmicas por trajetória (`Ç, H, J, K, X, Z`) e suavização com janela de histerese.
- **Múltiplos Modos de Reconhecimento:**
  - **Alfabeto Manual (A–Z / Ç)**
  - **Números (0–9)** em Libras e ASL
  - **Sinais Cotidianos** (`OLÁ`, `OBRIGADO`, `TUDO BEM`, `EU TE AMO`, `SIM`, `NÃO`, `POR FAVOR`, `DESCULPA`, `AJUDA`)
- **Comunicação Bidirecional (`Texto / Voz → Libras`):** Digite ou fale pelo microfone (Web Speech API) para animar a datilologia em Libras com os 27 SVGs dedicados.
- **Modo Prática Interativo:** Flashcards de letras e desafio de palavras com dicas corretivas por dedo em tempo real, pontuação, sequência (*streak*) e mapa de maestria.
- **Modo Conversa & Tela Gigante:** Histórico presencial bidirecional e exibição em tela cheia gigante com rotação de 180°.
- **Produtividade e Mãos Livres:** Autocompletar e corretor ortográfico PT-BR/EN, edição direta de frase com `Ctrl+Z`, frases salvas, espaço automático por pausa, gestos de comando, leitura em voz alta (TTS configurável) e exportação em **PNG**, **Cartão Bilíngue com Libras**, **TXT** e **Web Share**.
- **Detecção em Vídeo:** Upload ou *Drag & Drop* com controles de play/pause, busca, velocidade (`0.25x–1.5x`), passo quadro-a-quadro e exportação de transcrição (`.srt` / `.json`).
- **Acessibilidade (WCAG):** Zoom habilitado, foco preso em modais, tema escuro, modo alto contraste, ajuste de tamanho da fonte da frase, vibração tátil (`navigator.vibrate`) e suporte RTL.
- **Modo Desenvolvedor / Calibração:** Telemetria em tempo real e gravação local de amostras anônimas de landmarks (`.json`) para personalização via classificador ML client-side.

## Línguas de Sinais Suportadas

- 🇧🇷 **Libras** (Língua Brasileira de Sinais) — Core
- 🇺🇸 **ASL** (American Sign Language) — Core
- 🇬🇧 **BSL** (British Sign Language — vogais com 2 mãos) — Experimental
- 🇵🇹 **LGP** (Língua Gestual Portuguesa) — Experimental
- 🇮🇳 IPSL / 🇨🇳 CSL / 🇯🇵 JSL — *Em breve*

O **idioma da interface** (`pt-BR`, `en`, `pt-PT`, `ja`, `zh-CN`, `ur`) pode ser escolhido de forma independente da língua de sinais ativa.

## Executar Localmente

Para testar rapidamente via HTTP local:

```bash
python3 -m http.server 8080
```

Ou com HTTPS local (para testar câmera/PWA em outros dispositivos na rede):

```bash
python3 run.py
```

## Testes Automatizados

Requer Node.js 20+:

```bash
node --test tests/*.test.js
```

## Privacidade

- Todo o processamento (câmera, landmarks, classificação, calibração e histórico) ocorre exclusivamente no seu navegador.
- Nenhum vídeo, áudio ou dado pessoal é enviado a servidores externos.
