{
  lib,
  python3Packages,
  fetchFromGitHub,
}:

# alexdlaird/amazon-orders-mcp, an MCP server over Amazon order history, with
# the two libraries it's built on. None are in nixpkgs. Upstream runs it with
# `uvx`; building it here pins every piece to a tag and hash instead.
let
  py = python3Packages;

  # Sign-in and session handling. Playwright is its `browser` extra, which
  # `amazon-orders login --browser` and the server's sign_in tool need.
  amazon-auth = py.buildPythonPackage (finalAttrs: {
    pname = "amazon-auth";
    version = "1.1.3";
    pyproject = true;

    src = fetchFromGitHub {
      owner = "alexdlaird";
      repo = "amazon-auth";
      tag = finalAttrs.version;
      hash = "sha256-qBpx4kCA6jXmH/sXXSreKeJOW9ux3Qlno114q5I8BrM=";
    };

    build-system = [ py.setuptools ];
    dependencies = with py; [
      beautifulsoup4
      click
      pillow
      playwright
      pyotp
      pyyaml
      requests
    ];

    nativeCheckInputs = with py; [
      pytestCheckHook
      responses
    ];
    # Integration tests sign in to a real Amazon account.
    disabledTestPaths = [ "tests/integration" ];
    pythonImportsCheck = [ "amazonauth" ];
  });

  # The order-history scraper, and the `amazon-orders` CLI used to sign in on
  # a machine without a display.
  amazon-orders = py.buildPythonPackage (finalAttrs: {
    pname = "amazon-orders";
    version = "6.0.2";
    pyproject = true;

    src = fetchFromGitHub {
      owner = "alexdlaird";
      repo = "amazon-orders";
      tag = finalAttrs.version;
      hash = "sha256-SfjjdXuGGepA+f6w3pW3ZtI2YMWnsdLXQtxdYd9wbeY=";
    };

    build-system = [ py.setuptools ];
    dependencies = with py; [
      amazon-auth
      beautifulsoup4
      click
      pillow
      pyotp
      python-dateutil
      pyyaml
      requests
    ];

    nativeCheckInputs = with py; [
      # Some tests parse with lxml, the optional `lxml` extra.
      lxml
      pytestCheckHook
      responses
    ];
    disabledTestPaths = [ "tests/integration" ];
    pythonImportsCheck = [ "amazonorders" ];
  });
in
py.buildPythonApplication (finalAttrs: {
  pname = "amazon-orders-mcp";
  version = "3.0.3";
  pyproject = true;

  src = fetchFromGitHub {
    owner = "alexdlaird";
    repo = "amazon-orders-mcp";
    tag = finalAttrs.version;
    hash = "sha256-ZnERajBR2LezTYCYQfoACWsxJC+9Atq0SLkEyxFrM+E=";
  };

  build-system = [ py.setuptools ];
  dependencies = [
    amazon-auth
    amazon-orders
    py.mcp
  ];

  nativeCheckInputs = with py; [
    pytestCheckHook
    responses
  ];
  pythonImportsCheck = [ "amazonorders_mcp" ];

  # The server never asks for a password; it reuses the session that
  # `amazon-orders login` saves. Ship that CLI beside it.
  postInstall = ''
    ln -s ${lib.getExe' amazon-orders "amazon-orders"} $out/bin/amazon-orders
  '';

  passthru = { inherit amazon-auth amazon-orders; };

  meta = {
    description = "MCP server for Amazon order history, built on amazon-orders";
    homepage = "https://github.com/alexdlaird/amazon-orders-mcp";
    changelog = "https://github.com/alexdlaird/amazon-orders-mcp/blob/${finalAttrs.version}/CHANGELOG.md";
    license = lib.licenses.mit;
    mainProgram = "amazon-orders-mcp";
  };
})
