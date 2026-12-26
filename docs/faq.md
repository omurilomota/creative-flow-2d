# Perguntas frequentes (FAQ)

Respostas para as dúvidas mais comuns e problemas conhecidos do Creative Flow 2D (MVP).

---

## Geral

### O que é o Creative Flow 2D?
É um editor de animação 2D baseado em ossos (cut-out / rigging) que roda no navegador. Reúne desenho, camadas, esqueleto, animação por quadros-chave e exportação em um único documento.

### Preciso instalar algo?
Não. Tudo roda direto no navegador. Basta abrir o site e começar a usar.

### É gratuito?
Sim. Não há cadastro, assinatura nem pagamento.

### Precisa de internet?
Após carregar o editor, ele funciona localmente no seu navegador. Você só precisa de internet para abrir o site pela primeira vez e para baixar/exportar arquivos.

---

## Arquivos e salvamento

### Em que formato os projetos são salvos?
No formato nativo `.cflow.json` (texto) ou `.cflow.zip` (empacotado com imagens). Leia [Formatos](./formatos.md) para detalhes.

### Há salvamento automático na nuvem?
Não. Os projetos ficam no seu computador. Salve com `Ctrl+S` e mantenha backups.

### Posso editar o .cflow.json à mão?
Sim, é JSON de texto. Edite com cuidado: um erro de sintaxe pode impedir a abertura do arquivo.

### Abrir um .cflow.json criado em outro computador funciona?
Sim, desde que não dependa de caminhos de imagem locais que não existam no novo computador. Para projetos com imagens, use `.cflow.zip`.

---

## Desenho e camadas

### Posso importar imagens?
Sim. Use **Importar** no cabeçalho para adicionar PNG/JPG como novas camadas.

### O fundo é sempre transparente?
Sim. O documento nunca tem fundo sólido; todas as exportações usam transparência.

### Como reorganizar as camadas?
Arraste as camadas no painel **Camadas** para mudar a ordem de empilhamento. Camadas superiores desenham sobre as inferiores.

---

## Esqueleto e ossos

### Por que meu braço gira em torno do centro e não do ombro?
Porque o pivô não foi definido corretamente. Use a ferramenta **Pivô** (`J`) no modo Repouso e coloque o pivô no ponto de rotação desejado (ombro, cotovelo, etc.).

### Posso vincular uma camada a vários ossos?
Não no MVP. Uma camada é vinculada a um único osso.

### Posso mudar o pai de um osso depois de criado?
Sim. Use **reparentalizar** para mudar a hierarquia sem recriar ossos.

---

## Animação

### O movimento entre chaves fica em velocidade constante?
Sim no MVP: interpolação **linear** entre chaves. Não há editor de curvas de easing. Para simular aceleração, adicione mais chaves intermediárias.

### Como vejo o quadro anterior enquanto animo?
Ative o **onion skin** no painel de animação para ver os quadros vizinhos como referência fantasma.

### Posso fazer animação quadro-a-quadro (cels)?
Sim, desenhando cada quadro manualmente com o pincel/lápis na linha do tempo, sem usar ossos para aquela parte.

---

## Exportação

### Quais formatos posso exportar?
PNG (quadro atual), sequência de imagens, spritesheet e pacote para Godot. Leia [Exportar](./exportar.md).

### O que é o trim automático?
Remove as áreas transparentes ao redor de cada quadro antes de montar a spritesheet, deixando o atlas mais compacto.

### Posso exportar direto para o Godot?
Sim, o editor gera um pacote Godot com esqueleto, animações e atlas de sprites. Leia [Exportar](./exportar.md).

---

## Problemas conhecidos e limitações do MVP

| Problema / Limitação | Detalhe |
|----------------------|---------|
| Sem skinning, IK ou deformação | Transformações são rígidas (os ossos movem a camada inteira). |
| Sem editor de curvas | Interpolação linear entre chaves; sem easing não-linear. |
| Um osso por camada | Não é possível vincular uma camada a múltiplos ossos. |
| Projeto local, sem nuvem | Não há salvamento automático nem sincronização entre dispositivos. |
| Sem máscaras, mesclagem ou efeitos | Apenas desenho básico sobre camadas. |

---

## Onde relatar problemas ou sugerir melhorias?

Use o canal de issues do projeto ou fale diretamente com a equipe de desenvolvimento. Quanto mais detalhes (passos para reproduzir, navegador, mensagens de erro), mais fácil é corrigir.

---

## Próximos passos

Se sua dúvida não está aqui, comece por [Primeiros passos](./primeiros-passos.md) ou navegue pelas outras páginas desta documentação.
