/**
 * Chaves públicas do projeto (ed25519, formato SPKI em base64). O app só instala uma versão nova se a ficha dela
 * (update.json) tiver sido assinada por uma destas chaves. A chave privada que faz o par fica guardada como
 * segredo no repositório do GitHub (UPDATE_SIGNING_KEY) e só é usada pela montagem da versão
 * (.github/workflows/release.yml). Chave pública pode ser lida por qualquer um: é com ela que se confere.
 *
 * Uma lista, para dar para trocar de chave: a versão que trouxer a chave nova continua aceitando a antiga.
 */
export const UPDATE_KEYS: readonly string[] = ['MCowBQYDK2VwAyEAkv8lCbaQPtXNjFv6H3vLAO7CINf8oMYIrRHsjqRcQxc='];
