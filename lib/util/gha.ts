import { randomUUID } from "node:crypto"
import { appendFileSync, existsSync } from "node:fs"
import { EOL } from "node:os"
import { env, stdout } from "node:process"

// https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-commands

export function debug(msg: string): void {
  issueCommand('debug', {}, msg)
}

// actions/core@v3.0.0/src/core.ts, but simpler
export function getInput(name: string): string {
  const key = `INPUT_${name.replace(/ /g, '_').toUpperCase()}`
  return env[key]?.trim() ?? ''
}

// actions/core@v3.0.0/src/core.ts, but simpler
export function setOutput(name: string, value: string): void {
  if (!issueFileCommand('OUTPUT', name, value)) {
    stdout.write(EOL)
    issueCommand("set-output", { name }, value)
  }
}

// actions/core@v3.0.0/src/oidc-utils.ts
export function hasIDToken(): boolean {
  return !!env['ACTIONS_ID_TOKEN_REQUEST_URL'] && !!env['ACTIONS_ID_TOKEN_REQUEST_TOKEN']
}

// actions/core@v3.0.0/src/oidc-utils.ts, but simpler
export async function getIDToken(audience?: string): Promise<string> {
  const url = env['ACTIONS_ID_TOKEN_REQUEST_URL']
  const token = env['ACTIONS_ID_TOKEN_REQUEST_TOKEN']
  if (!url || !token) {
    throw new Error(`Missing ACTIONS_ID_TOKEN_REQUEST_URL or ACTIONS_ID_TOKEN_REQUEST_TOKEN (does the job have the id-token:write permission?)`)
  }
  const u = new URL(url)
  if (audience) {
    u.searchParams.set('audience', audience)
  }
  const resp = await fetch(u, {
    headers: {
      'Accept': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
  })
  const text = await resp.text()
  if (resp.status !== 200) {
    throw new Error(`Get OIDC token: response status ${resp.status} (body: ${JSON.stringify(text)})`)
  }
  const obj = JSON.parse(text) as {
    value: string,
  }
  if (typeof obj?.value !== 'string' || !obj.value) {
    throw new Error(`Get OIDC token: response missing value`)
  }
  return obj.value
}

// actions/core@v3.0.0/src/command.ts, but simpler
export function issueCommand(command: string, properties: {[key: string]: any}, message: string): void {
  let props = ''
  if (properties) {
    for (const [key, val] of Object.entries(properties)) {
      if (val) {
        if (props) {
          props += ','
        } else {
          props += ' '
        }
        props += `${key}=${val.toString().replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A').replaceAll(':', '%3A').replaceAll(',', '%2C')}`
      }
    }
  }
  stdout.write(`::${command}${props}::${message.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A')}${EOL}`)
}

// actions/core@v3.0.0/src/file-command.ts, but simpler
function issueFileCommand(command: string, key: string, value: string): boolean {
  const path = env[`GITHUB_${command}`]
  if (path) {
    if (!existsSync(path)) {
      throw new Error(`Missing ${command} command file ${path}`)
    }
    const delim = `ghadelimiter_${randomUUID()}`
    if (key.includes(delim) || value.includes(delim)) {
      throw new Error(`Key/value includes random delimiter ${delim}`)
    }
    appendFileSync(path, `${key}<<${delim}${EOL}${value}${EOL}${delim}${EOL}`, { encoding: 'utf8' })
    return true
  }
  return false
}
