# Reabertura de vinho e pizza

Ação da recepção autenticada chama RPC transacional; remove marcador atual, reabre a sessão existente quando houver e preserva inscrições canceladas e eventos dos ciclos. Pizza sem sessão não cria sessão fictícia. Cinema não possui reabertura neste escopo. Testes SQL cobriram dois ciclos e ausência de reativação; cinco testes da action e um da interface. Concorrência e matriz completa permanecem parciais.
