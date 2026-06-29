# DJI RC-N1/N2/N3 as Xbox 360 Controller

A lightweight, high-performance Node.js application that turns your physical **DJI RC-N1**, **DJI RC-N2**, or **DJI RC-N3** remote controller into a virtual Xbox 360 gamepad for your PC. It also features a built-in WebGL 3D flight simulator right in your browser.  

---

## What is this app for?

When you connect a DJI remote controller to a computer via USB, it does not register as a standard joystick. This application:

1. **Reads the raw USB serial telemetry data** from the controller in real-time.
2. **Emulates a virtual Xbox 360 Controller** on your Windows PC.
3. Allows you to fly in **commercial/consumer drone simulators** (like Zephyr, DJI Fly Simulator, Liftoff, etc.) using your actual DJI controller.
4. Serves a **Web Dashboard** with a built-in **WebGL DJI Mini 3D Simulator** so you can practice flying directly in your browser.

---

## System Requirements

* **OS**: Windows 10 or 11 (64-bit).
* **[Node.js](https://nodejs.org/en/download)**: LTS version installed.
* **[ViGEmBus Driver](https://github.com/ViGEm/ViGEmBus/releases)**: Required to emulate virtual controllers on Windows.
* **[DJI Assistant 2 (Consumer Drones Series)](https://www.dji.com/be/downloads/softwares/dji-assistant-2-consumer-drones-series)**: Must be installed so your system has the official DJI USB VCOM drivers.

If all of the above is correct, you should see the controller as **"DJI USB VCOM For Protocol (COMx)"** in the device manager of Windows under "Ports (COM & LPT)"  
![DJI USB VCOM](assets/com_ports.webp)

> [!IMPORTANT]
> Make sure **DJI Assistant 2 is completely closed** before running this app, as it will lock the controller's COM port.

---

## Installation & Running

1. **Clone or download** this repository.
2. Open your terminal (PowerShell or Command Prompt) in the repository folder.
3. Install the dependencies:

   ```bash
   npm install
   ```

4. Turn on your DJI Remote Controller and plug it into your computer via USB.
5. Start the application:

   ```bash
   npm start
   ```

6. Open your browser and navigate to: `http://localhost:9647/` to view the dashboard and configure settings.

---

## Controller & Configuration Settings

You can customize your stick feel and mapping directly from the Web Dashboard or by modifying the `.env` file in the root folder:

* **Stick Mode**:
  * **Mode 2 (Default)**: Throttle/Yaw on the left stick, Pitch/Roll on the right stick.
  * **Mode 1**: Throttle/Roll on the right stick, Pitch/Yaw on the left stick.
* **Exponential Curves (Expo)**: Smooths out center stick sensitivity (adjustable per axis `EXPO_LX`, `EXPO_LY`, `EXPO_RX`, `EXPO_RY`).
* **Stick Smoothing**: Reduces stick noise with exponential moving average filtering.
* **Stick Deadzone**: Ignores tiny raw telemetry drift around the stick center (default is `15`).
* **Camera Wheel**: Map the left gimbal dial to trigger virtual button clicks (A & B) on the controller (perfect for resetting the drone in external simulators).

![DJI RC-Nx Controller Settings](assets/controller_settings.webp)

---

## Built-in WebGL Simulator

The app hosts a self-contained 3D WebGL flight simulator.

* **How to play**: Open [http://localhost:9647/mini](http://localhost:9647/mini) in your browser.
* **Flight Mechanics**:
  * It simulates a **GPS-stabilized DJI Mini** drone.
  * **Auto-Hover**: Releasing the sticks will automatically brake and hover the drone in place, holding its current position and altitude.

![DJI Mini 3D Simulator](assets/simulator.webp)

---

## Use with Other Simulators

Once `npm start` is running and the virtual Xbox controller is active:

1. Launch any FPV or drone simulator of your choice.
2. The game will automatically detect a new **Xbox 360 Controller** connected to your PC.
3. Go to the simulator's control settings and perform the **in-game controller calibration wizard**.
4. Fly!

![DJI RC-N1 controller with Zaphyr simulator](assets/Zephyr_simulator.webp)

### Tested Simulators

This tool has been verified to work with:

* [Zephyr](https://zephyr-sim.com/)
* [DJI Fly Simulator](https://www.dji.com/be/downloads/products/dji-virtual-flight#other_software)
* [DroneSimPro](https://www.dronesimpro.com/)
