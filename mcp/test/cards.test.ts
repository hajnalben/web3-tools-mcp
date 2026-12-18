import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { describe, expect, it } from 'vitest'
import { createMcpServer } from '../src/mcp-server.js'
import { PAIRING_UI, RESULTS_UI, SIGNING_UI } from '../src/ui.js'

/**
 * An MCP Apps host draws a card only if the tool points at it and the resource reads back
 * as an app; any other host sees the tools exactly as before.
 */
async function connect() {
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair()
  await createMcpServer().connect(serverSide)
  const client = new Client({ name: 'test', version: '0' })
  await client.connect(clientSide)
  return client
}

describe('cards', () => {
  it('are linked from the tools that send transactions and pair wallets, and not from the rest', async () => {
    const { tools } = await (await connect()).listTools()
    const meta = (name: string) => tools.find((tool) => tool.name === name)?._meta

    for (const name of ['send_native_token', 'send_erc20_token', 'write_contract']) {
      expect(meta(name)).toEqual({ ui: { resourceUri: SIGNING_UI } })
    }
    expect(meta('pair_phone_wallet')).toEqual({ ui: { resourceUri: PAIRING_UI } })
    expect(meta('sign_message')).toBeUndefined()
    expect(meta('get_gas_price')).toBeUndefined()
  })

  it('draw the read results that read poorly as JSON', async () => {
    const { tools } = await (await connect()).listTools()
    expect(tools.find((tool) => tool.name === 'trace_transaction')).toBeDefined()
    for (const name of ['trace_transaction', 'simulate_contract', 'get_portfolio', 'simulate_bundle']) {
      // get_portfolio and simulate_bundle are offered only with an Alchemy key.
      const tool = tools.find((candidate) => candidate.name === name)
      if (tool) expect(tool._meta).toEqual({ ui: { resourceUri: RESULTS_UI } })
    }
  })

  it('hand a card the chain’s name and explorer, outside the text the model reads', async () => {
    const result = await (await connect()).callTool({
      name: 'simulate_contract',
      arguments: {
        chain: 'mainnet',
        contractAddress: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
        functionAbi: 'function decimals() view returns (uint8)'
      }
    })
    expect(result._meta).toEqual({
      'web3-tools/chains': { mainnet: { name: 'Ethereum', symbol: 'ETH', explorer: 'https://etherscan.io' } }
    })
    expect(JSON.stringify(result.content)).not.toContain('etherscan')
  })

  it('keep the pairing card’s own tool away from the agent', async () => {
    const { tools } = await (await connect()).listTools()
    expect(tools.find((tool) => tool.name === 'wait_for_pairing')?._meta).toEqual({ ui: { visibility: ['app'] } })
  })

  it('read back as MCP Apps that speak the handshake', async () => {
    const client = await connect()
    for (const uri of [SIGNING_UI, PAIRING_UI, RESULTS_UI]) {
      const { contents } = await client.readResource({ uri })
      expect(contents[0]).toMatchObject({ uri, mimeType: 'text/html;profile=mcp-app' })
      expect(contents[0].text).toContain("'ui/initialize'")
    }
  })
})
