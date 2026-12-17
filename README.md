# Meus Controles — PWA

Aplicativo web instalável (PWA) e offline para acompanhar seus gastos e consumos da casa e do carro: botijão de gás, garrafões de água 20L (estoque, trocas, reservas e garrafão exclusivo Indaiá), energia elétrica, automóvel (abastecimentos e manutenções) e visão geral consolidada.

## Desenvolvimento

Requer Node.js 22.13 ou superior.

```bash
npm install
npm run dev
```

Para validar o build estático e os testes:

```bash
npm run lint
npm test
```

## Publicação

O push na branch `main` gera a exportação estática (`./out`) e publica automaticamente no GitHub Pages via GitHub Actions.

## Dados e backup

Os dados ficam armazenados localmente no dispositivo (IndexedDB). Use o backup JSON em **Ajustes** para salvar ou restaurar suas compras, garrafões, trocas, contas de energia, abastecimentos, manutenções, fornecedores e preferências.

## Testes de interface movel

Instale o Chromium do Playwright uma vez e execute os fluxos responsivos:

```bash
npx playwright install chromium
npm run test:e2e
```

A Visao Geral permite configurar limites mensais por categoria. Esses limites sao salvos no aparelho e incluidos no backup JSON. O aplicativo tambem informa quando esta offline e quando uma nova versao esta pronta para atualizar.
