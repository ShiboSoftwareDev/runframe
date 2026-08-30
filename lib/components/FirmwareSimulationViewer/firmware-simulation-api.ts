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
    | "power_fault"
    | "hardware_fault"
    | "error"
  usb: {
    is_connected: boolean
    is_powered: boolean
    is_enumerated: boolean
    port_status:
      | "disconnected"
      | "powered"
      | "hardware_fault"
      | "overcurrent_fault"
    device_mode: "off" | "sam_ba_bootloader" | "application"
  }
  hardware_check: {
    status: "unchecked" | "passed" | "failed"
    issues: string[]
    shorts: Array<{
      layer: string
      x_mm: number
      y_mm: number
      first_owner_labels: string[]
      second_owner_labels: string[]
      pixel_count: number
    }>
  }
  reset_control?: {
    component_name: string
    bootloader_entry_method: "double_press"
    max_interval_ms: number
    presses_registered: 0 | 1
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

export const connectFirmwareUsb = async (request: {
  apiBaseUrl: string
  circuitJson: CircuitJson
}): Promise<FirmwareSimulationState> =>
  postFirmwareAction(request.apiBaseUrl, "connect_usb", {
    circuit_json: request.circuitJson,
  })

export const disconnectFirmwareUsb = async (
  apiBaseUrl: string,
): Promise<FirmwareSimulationState> =>
  postFirmwareAction(apiBaseUrl, "disconnect_usb")

export const pressFirmwareReset = async (request: {
  apiBaseUrl: string
  circuitJson: CircuitJson
}): Promise<FirmwareSimulationState> =>
  postFirmwareAction(request.apiBaseUrl, "press_reset", {
    circuit_json: request.circuitJson,
  })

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
      }),
    }),
  )

export const deleteFirmwareSimulation = async (
  apiBaseUrl: string,
): Promise<FirmwareSimulationState> =>
  postFirmwareAction(apiBaseUrl, "disconnect_usb")
