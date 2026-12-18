import { readFileSync } from 'node:fs'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { CHAINS, type ChainName } from './chains.js'
import { getClientManager } from './client.js'

/**
 * Cards an MCP Apps host draws in place of a tool's JSON.
 *
 * The signing card shows what is being signed and follows it until it is mined; the pairing
 * card shows a scannable QR and follows it until a wallet approves. They show and follow,
 * never sign: a host's sandbox has no wallet, and the wallet's own confirmation screen is the
 * one a person should be trusting anyway. The results card draws a call tree, a portfolio or a
 * simulation that reads poorly as JSON. A host without MCP Apps ignores all of this and the
 * tool's text result is the whole answer.
 */
export const SIGNING_UI = 'ui://web3-tools/signing-request'
export const PAIRING_UI = 'ui://web3-tools/pair-wallet'
export const RESULTS_UI = 'ui://web3-tools/results'
const MIME_TYPE = 'text/html;profile=mcp-app'

/**
 * Names, native symbols and explorers of the chains a result mentions, for a card to label
 * and link them. Sent in the result's `_meta`, which the host hands to the card and keeps out
 * of the model's context.
 */
export function cardChains(chains: ChainName[]) {
  return {
    'web3-tools/chains': Object.fromEntries(
      chains.map((chain) => [
        chain,
        {
          name: CHAINS[chain].chain.name,
          symbol: CHAINS[chain].chain.nativeCurrency.symbol,
          explorer: getClientManager().explorerUrl(chain)
        }
      ])
    )
  }
}

/** `_meta.ui` for every tool that has a card, or exists only for one. */
export const TOOL_UI: Record<string, { resourceUri?: string; visibility?: Array<'model' | 'app'> }> = {
  send_native_token: { resourceUri: SIGNING_UI },
  send_erc20_token: { resourceUri: SIGNING_UI },
  write_contract: { resourceUri: SIGNING_UI },
  pair_phone_wallet: { resourceUri: PAIRING_UI },
  wait_for_pairing: { visibility: ['app'] },
  trace_transaction: { resourceUri: RESULTS_UI },
  get_portfolio: { resourceUri: RESULTS_UI },
  simulate_bundle: { resourceUri: RESULTS_UI },
  simulate_contract: { resourceUri: RESULTS_UI }
}

const CARDS = [
  { name: 'signing_request_card', title: 'Signing request', uri: SIGNING_UI, file: 'signing-request.html', ui: {} },
  { name: 'results_card', title: 'Result', uri: RESULTS_UI, file: 'results.html', ui: {} },
  // Copying the pairing link is the one way to pair that works in every wallet.
  {
    name: 'pair_wallet_card',
    title: 'Pair a phone wallet',
    uri: PAIRING_UI,
    file: 'pair-wallet.html',
    ui: { permissions: { clipboardWrite: {} } }
  }
]

export function registerCards(server: McpServer) {
  for (const card of CARDS) {
    server.registerResource(card.name, card.uri, { title: card.title, mimeType: MIME_TYPE }, async () => ({
      contents: [
        {
          uri: card.uri,
          mimeType: MIME_TYPE,
          // Copied beside this file by the build, as the clear-signing index is.
          text: readFileSync(new URL(`./${card.file}`, import.meta.url), 'utf8'),
          _meta: { ui: { prefersBorder: true, ...card.ui } }
        }
      ]
    }))
  }
}
