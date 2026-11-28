import { spawn } from "child_process"
import fs from "fs"

function getBackupFile() {
  const backupExists = fs.existsSync("./ex/package.backup.json")
  if (!backupExists) return undefined

  try {
    const rawFile = fs.readFileSync("./ex/package.backup.json", "utf-8")

    const backupFile = JSON.parse(rawFile)

    if (!backupFile["deps"] || !backupFile["devDeps"] || !backupFile["exactDeps"]) {
      return undefined
    }

    console.log("Found backup file!")

    return backupFile
  } catch (err) {
    console.error(err)
    return undefined
  }
}

function createBackupFromPackageJSON() {
  const fileExists = fs.existsSync("./package.json")
  if (!fileExists) return undefined

  try {
    const rawFile = fs.readFileSync("./package.json", "utf-8")

    const filePackage = JSON.parse(rawFile)

    const modifiedPackage = JSON.parse(rawFile)

    const backup = { deps: [], devDeps: [], exactDeps: [] }

    Object.keys(filePackage.dependencies).forEach((k) => {
      if (k === "webfont-awesome-pro") {
        backup.exactDeps.push(k)
      } else {
        backup.deps.push(k)
      }
    })

    Object.keys(filePackage.devDependencies).forEach((k) => {
      if (k === "typescript") {
        backup.devDeps.push("typescript@6.0.3")
      } else {
        backup.devDeps.push(k)
      }
    })

    fs.writeFileSync("./ex/package.backup.json", JSON.stringify(backup, null, 2), "utf-8")

    console.log("Found package.json!")

    modifiedPackage.devDependencies = {}
    modifiedPackage.dependencies = {}

    fs.writeFileSync("./package.json", JSON.stringify(modifiedPackage, null, 2), "utf-8")

    return backup
  } catch (err) {
    console.error(err)
    return undefined
  }
}

async function removeOldFile(file) {
  return new Promise((resolve) => {
    console.log(`Removing ${file}`)
    const fileExists = fs.existsSync(`${file}`)

    if (!fileExists) return resolve(true)

    const destroyPackage = spawn(`rm -rf ${file}`, {
      shell: true,
      stdio: "inherit"
    })

    destroyPackage.on("close", (code) => {
      if (code === 0) {
        console.log(`${file} removed.`)
        resolve(true)
      } else {
        console.error(`Process exited with code ${code}`)
        resolve(false)
      }
    })
  })
}

async function installPackage(cmd) {
  return new Promise((resolve) => {
    const install = spawn(`${cmd}`, {
      shell: true,
      stdio: "inherit"
    })

    install.on("close", (code) => {
      if (code === 0) {
        console.log("Packages installed successfully.")
        resolve(true)
      } else {
        console.error(`Process exited with code ${code}`)
        resolve(false)
      }
    })
  })
}

async function startUpdate(backup) {
  const removedModules = await removeOldFile("node_modules")
  if (!removedModules) {
    throw new Error("Error deleting node_modules")
  }
  const removedLock = await removeOldFile("package-lock.json")
  if (!removedLock) {
    throw new Error("Error deleting package-lock.json")
  }

  const deps = backup.deps.join(" ")
  const devDeps = backup.devDeps.join(" ")
  const exactDeps = backup.exactDeps.join(" ")

  console.log("Installing devDependencies")
  const instalDevDeps = await installPackage(`npm install --save-dev ${devDeps}`)
  if (!instalDevDeps) {
    throw new Error("Error installing " + backup.devDeps.join(", "))
  }

  console.log("Installing dependencies")
  const installDeps = await installPackage(`npm install ${deps}`)
  if (!installDeps) {
    throw new Error("Error installing " + backup.deps.join(", "))
  }

  console.log("Installing custom dependencies")
  const installExactDeps = await installPackage(`npm install --save-exact ${exactDeps}`)
  if (!installExactDeps) {
    throw new Error("Error installing " + backup.exactDeps.join(", "))
  }

  fs.rmSync("./ex/package.backup.json")

  console.log("Process finished.")

  process.exit(0)
}

async function updateModulesVersion() {
  const backupFile = getBackupFile()
  if (backupFile) {
    return await startUpdate(backupFile)
  }

  const existingFile = createBackupFromPackageJSON()
  if (existingFile) {
    return await startUpdate(existingFile)
  }

  throw new Error("No backup or existing package found!")
}

updateModulesVersion()
