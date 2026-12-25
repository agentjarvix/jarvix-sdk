/** Vitest global setup: the PostgreSQL a test run uses when no server is configured. */
import { GenericContainer, Wait } from "testcontainers";

export const urlVariable = "SDK_TEST_POSTGRES_URL";
/** The image the Runtime uses, so both share one download. The SDK needs only plain PostgreSQL. */
const image = "pgvector/pgvector:1.0.0-pg19-trixie";

/**
 * Starts one disposable server for the whole run when the URL is unset and hands its administrator URL to the test
 * files. Ryuk removes it if the run dies.
 */
export async function setup(): Promise<(() => Promise<void>) | undefined>
{
  if (process.env[urlVariable]?.trim()) return undefined;
  const container = await new GenericContainer(image)
    .withEnvironment({ POSTGRES_PASSWORD: "postgres" })
    .withExposedPorts(5432)
    // The image restarts PostgreSQL once after running its init scripts.
    .withWaitStrategy(Wait.forLogMessage(/database system is ready to accept connections/u, 2))
    .start();
  process.env[urlVariable] = `postgres://postgres:postgres@${container.getHost()}:${
    String(container.getMappedPort(5432))
  }/postgres`;
  return async () =>
  {
    Reflect.deleteProperty(process.env, urlVariable);
    await container.stop();
  };
}
