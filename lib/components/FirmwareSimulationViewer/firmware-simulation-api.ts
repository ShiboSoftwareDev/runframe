import type { CircuitJson } from "circuit-json"

export interface FirmwareProgrammingReceipt {
  method: "usb_sam_ba"
  bytes_written: number
  sha256: string
  is_verified: boolean
}

export interface FirmwareButtonState {
  component_name: string
  is_pressed: boolean
}

export interface FirmwareLedState {
  component_name: string
  is_on: boolean
}

export interface FirmwareSimulationState {
  is_configured: boolean
  is_running: boolean
  display_status:
    | "not_configured"
    | "stopped"
    | "programming"
    | "ready"
    | "error"
  firmware_file_path?: string
  mcu_component_name?: string
  programming?: FirmwareProgrammingReceipt
  buttons: FirmwareButtonState[]
  leds: FirmwareLedState[]
  virtual_time_ms: number
  error_message?: string
}

interface FirmwareSimulationResponse {
  firmware_simulation: FirmwareSimulationState
}

interface ErrorResponse {
  error?: {
    error_code?: string
    message?: string
  }
}

const getEndpoint = (apiBaseUrl: string, verb: string): string =>
  `${apiBaseUrl.replace(/\/$/, "")}/firmware_simulation/${verb}`

const parseResponse = async (
  response: Response,
): Promise<FirmwareSimulationState> => {
  const responseBody = (await response.json()) as
    | FirmwareSimulationResponse
    | ErrorResponse
  if (!response.ok || !("firmware_simulation" in responseBody)) {
    throw new Error(
      "error" in responseBody
        ? (responseBody.error?.message ?? "Firmware simulation request failed")
        : "Firmware simulation request failed",
    )
  }
  return responseBody.firmware_simulation
}

export const getFirmwareSimulation = async (
  apiBaseUrl: string,
): Promise<FirmwareSimulationState> =>
  parseResponse(
    await fetch(getEndpoint(apiBaseUrl, "get"), {
      cache: "no-store",
    }),
  )

export const createFirmwareSimulation = async (request: {
  apiBaseUrl: string
  circuitJson: CircuitJson
}): Promise<FirmwareSimulationState> =>
  parseResponse(
    await fetch(getEndpoint(request.apiBaseUrl, "create"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ circuit_json: request.circuitJson }),
    }),
  )

export const updateFirmwareSimulation = async (request: {
  apiBaseUrl: string
  buttonComponentName?: string
  isPressed?: boolean
  advanceTimeMs?: number
}): Promise<FirmwareSimulationState> =>
  parseResponse(
    await fetch(getEndpoint(request.apiBaseUrl, "update"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...(request.buttonComponentName === undefined
          ? {}
          : { button_component_name: request.buttonComponentName }),
        ...(request.isPressed === undefined
          ? {}
          : { is_pressed: request.isPressed }),
        ...(request.advanceTimeMs === undefined
          ? {}
          : { advance_time_ms: request.advanceTimeMs }),
      }),
    }),
  )

export const deleteFirmwareSimulation = async (
  apiBaseUrl: string,
): Promise<FirmwareSimulationState> =>
  parseResponse(
    await fetch(getEndpoint(apiBaseUrl, "delete"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    }),
  )
