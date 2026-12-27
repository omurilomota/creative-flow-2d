# Contribuição

Obrigado por considerar contribuir com o Creative Flow 2D! Este é um projeto de código aberto dedicado a animadores 2D e desenvolvedores Godot.

## Como contribuir

### Relatar bugs
Abra uma issue no GitHub com:
- Descrição clara do bug
- Passos para reproduzir
- Comportamento esperado vs. comportamento atual
- Capturas de tela, se aplicável
- Versão do navegador e sistema operacional

### Sugerir melhorias
Abra uma issue com:
- Descrição da funcionalidade desejada
- Caso de uso
- Por que seria útil para outros usuários

### Enviar pull requests
1. Faça um fork do repositório
2. Crie uma branch a partir de `master`: `git checkout -b minha-feature`
3. Faça suas alterações
4. Teste localmente antes de abrir o PR:
   ```bash
   ./node_modules/.bin/tsc --noEmit   # tipos (exit 0)
   npm test                           # 68 testes (Vitest)
   npm run build                      # build de produção
   ```
   Para os testes de fumaça no navegador (opcional):
   ```bash
   npx playwright install chromium
   npm run test:e2e
   ```
5. Commit suas alterações: `git commit -m "feat: descrição"`
6. Push para o seu fork: `git push origin minha-feature`
7. Abra um Pull Request contra `master`

### Padrões de código
- TypeScript com `strict` ativado
- Componentes React funcionais com hooks
- Estilo industrial (fundo preto, bordas duras, sem blur)
- Comentários em português
- Commits em português (ex: `feat: nova funcionalidade`, `fix: correção de bug`)

## Licença

Este projeto está sob a licença MIT. Veja o arquivo `LICENSE` para mais detalhes.
