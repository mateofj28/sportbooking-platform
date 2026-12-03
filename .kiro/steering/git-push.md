# Subir cambios: SIEMPRE a los dos repositorios

El proyecto tiene **dos remotos** y cada cambio se sube a **los dos**. Si se sube a uno solo, el deploy puede
quedar con una versión vieja (pasó con el drawer del celular: estaba en `sportarg` y no en `origin`).

| Remoto | Repositorio |
|---|---|
| `origin` | `https://github.com/mateofj28/sportbooking-platform.git` |
| `sportarg` | `https://github.com/Sport-Arg/SportArg10-.git` |

## Cómo

Después de verificar el build (`npx next build` en `frontend`) y commitear en `main`:

```powershell
git push origin main
git push sportarg main
```

Nunca usar solo `git push`: la rama sigue a un solo remoto (`sportarg`).

## Verificar

Antes de decir que un cambio está subido, confirmar que los dos remotos están en el mismo commit que `HEAD`:

```powershell
git fetch origin; git fetch sportarg
git rev-parse HEAD origin/main sportarg/main
```

Las tres líneas tienen que ser iguales. Si alguna difiere, volver a hacer el push que falta.
Al informar, decir el commit y que está en los dos remotos.
