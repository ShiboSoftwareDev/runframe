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
    | "building"
    | "programming"
    | "bootloader"
    | "ready"
    | "error"
  usb: {
    is_connected: boolean
    is_powered: boolean
    device_mode: "off" | "sam_ba_bootloader" | "application"
  }
  firmware_project?: {
    source_file_path: string
    artifact_file_path: string
    language: string
    build_status: "not_built" | "building" | "succeeded" | "failed"
    build_output?: string
    has_build_artifact: boolean
    is_build_current: boolean
  }
  firmware_file_path?: string
  mcu_component_name?: string
  programming?: FirmwareProgrammingReceipt
  buttons: FirmwareButtonState[]
  leds: FirmwareLedState[]
  virtual_time_ms: number
  error_message?: string
}

export interface FirmwareSource {
  file_path: string
  language: string
  content: string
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

interface FirmwareSourceResponse {
  firmware_source: FirmwareSource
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

export const getFirmwareSource = async (
  apiBaseUrl: string,
): Promise<FirmwareSource> => {
  const response = await fetch(getEndpoint(apiBaseUrl, "get_source"), {
    cache: "no-store",
  })
  const responseBody = (await response.json()) as
    | FirmwareSourceResponse
    | ErrorResponse
  if (!response.ok || !("firmware_source" in responseBody)) {
    throw new Error(
      "error" in responseBody
        ? (responseBody.error?.message ?? "Unable to load firmware source")
        : "Unable to load firmware source",
    )
  }
  return responseBody.firmware_source
}

const postFirmwareAction = async (
  apiBaseUrl: string,
  verb: string,
  requestBody: object = {},
): Promise<FirmwareSimulationState> =>
  parseResponse(
    await fetch(getEndpoint(apiBaseUrl, verb), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(requestBody),
    }),
  )

export const saveFirmwareSource = async (request: {
  apiBaseUrl: string
  sourceCode: string
}): Promise<FirmwareSimulationState> =>
  postFirmwareAction(request.apiBaseUrl, "save_source", {
    source_code: request.sourceCode,
  })

export const buildFirmware = async (
  apiBaseUrl: string,
): Promise<FirmwareSimulationState> => postFirmwareAction(apiBaseUrl, "build")

export const connectFirmwareUsb = async (
  apiBaseUrl: string,
): Promise<FirmwareSimulationState> =>
  postFirmwareAction(apiBaseUrl, "connect_usb")

export const disconnectFirmwareUsb = async (
  apiBaseUrl: string,
): Promise<FirmwareSimulationState> =>
  postFirmwareAction(apiBaseUrl, "disconnect_usb")

export const enterFirmwareBootloader = async (
  apiBaseUrl: string,
): Promise<FirmwareSimulationState> =>
  postFirmwareAction(apiBaseUrl, "enter_bootloader")

export const createFirmwareSimulation = async (request: {
  apiBaseUrl: string
  circuitJson: CircuitJson
}): Promise<FirmwareSimulationState> =>
  parseResponse(
    await fetch(getEndpoint(request.apiBaseUrl, "program"), {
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
  postFirmwareAction(apiBaseUrl, "disconnect_usb")
