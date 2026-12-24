/**
 * Jarvix architectural rules: a layer-first SDK whose domain is free of infrastructure.
 */
import path from "node:path";

const sdkSource = /^src\/(.+)$/u;
const kebabCaseFile = /^[a-z0-9]+(?:-[a-z0-9]+)*(?:\.d)?\.ts$/u;
const sdkDomainRoles = new Set(["entities", "repositories", "exceptions"]);
const transportCalls = new Set(["fetch"]);
const transportConstructors = new Set(["WebSocket", "EventSource", "XMLHttpRequest"]);

/** The path from the repository root, where ESLint runs. */
function repositoryPath(context, filename)
{
  return path.relative(context.cwd, filename).replaceAll("\\", "/");
}

function importSources(check)
{
  return {
    ImportDeclaration: (node) => check(node, node.source.value),
    ExportNamedDeclaration: (node) =>
    {
      if (node.source !== null) check(node, node.source.value);
    },
    ExportAllDeclaration: (node) => check(node, node.source.value),
    ImportExpression: (node) =>
    {
      if (node.source.type === "Literal") check(node, node.source.value);
    },
  };
}

/** SDK layers group the domain by subdomain and keep domain rules free of infrastructure. */
const sdkArchitecture = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      placement:
        "Place SDK code in application/<concern>/, domain/{entities,repositories,exceptions}/<subdomain>/, or infrastructure/<technology>/. Related domain values share their entity's subdomain folder. Entities and repositories require a subdomain; public barrels stay within their owning layer.",
      fileName: "SDK file names are kebab-case.",
      dependency:
        "SDK domain depends on domain contracts and pure schema or hash facilities; application depends on domain; infrastructure never imports application. Nothing in src imports a file outside src.",
      transport: "SDK domain and application contracts do not perform network calls.",
    },
  },
  create(context)
  {
    const { filename } = context;
    const match = sdkSource.exec(repositoryPath(context, filename));
    if (match === null) return {};
    const segments = match[1].split("/");
    const [layer, role] = segments;
    const allowedLocation = layer === "domain"
      ? sdkDomainRoles.has(role) && segments.length >= 4
      : (layer === "application" || layer === "infrastructure") && segments.length >= 3;
    function check(node, source)
    {
      if (typeof source !== "string") return;
      let forbidden = false;
      if (source.startsWith("."))
      {
        const target = sdkSource.exec(repositoryPath(context, path.resolve(path.dirname(filename), source)));
        const targetLayer = target?.[1].split("/")[0];
        forbidden = target === null
          || (layer === "domain" && targetLayer !== "domain")
          || (layer === "application" && targetLayer === "infrastructure")
          || (layer === "infrastructure" && targetLayer === "application");
      }
      else if (layer === "domain")
      {
        forbidden = source !== "zod" && source !== "node:crypto";
      }
      if (forbidden) context.report({ node, messageId: "dependency" });
    }
    return {
      Program(node)
      {
        if (!allowedLocation) context.report({ node, messageId: "placement" });
        if (!kebabCaseFile.test(path.basename(filename))) context.report({ node, messageId: "fileName" });
      },
      ...importSources(check),
      CallExpression(node)
      {
        if (
          layer !== "infrastructure" && node.callee.type === "Identifier"
          && transportCalls.has(node.callee.name)
        )
        {
          context.report({ node, messageId: "transport" });
        }
      },
      NewExpression(node)
      {
        if (
          layer !== "infrastructure" && node.callee.type === "Identifier"
          && transportConstructors.has(node.callee.name)
        )
        {
          context.report({ node, messageId: "transport" });
        }
      },
    };
  },
};

export const jarvixPlugin = {
  meta: { name: "jarvix" },
  rules: {
    "sdk-architecture": sdkArchitecture,
  },
};
