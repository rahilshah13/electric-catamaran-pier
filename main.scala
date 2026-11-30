//> using scala "3.3.1"
//> using dep "com.lihaoyi::requests:0.9.3"
//> using dep "com.lihaoyi::ujson:4.4.3"
//> using dep "com.itextpdf:itextpdf:5.5.13.7"

import com.sun.net.httpserver.{HttpServer, HttpHandler, HttpExchange}
import java.net.{HttpURLConnection, InetSocketAddress, URLDecoder, URI}
import java.nio.charset.StandardCharsets
import java.nio.file.{Files, Paths}
import java.security.MessageDigest
import java.io.{BufferedReader, File, FileInputStream, InputStreamReader, PrintWriter, StringWriter}
import java.util.concurrent.ConcurrentHashMap
import scala.util.{Try, Using}
import sys.process._
import com.itextpdf.text.{Document, Paragraph}
import com.itextpdf.text.pdf.PdfWriter

object Main extends App {
  val server = HttpServer.create(new InetSocketAddress("0.0.0.0", 8080), 0)
  val cacheDir = Paths.get("step_cache")
  val logicFile = new File("logic.pl")
  Files.createDirectories(cacheDir)

  val stepCache = new ConcurrentHashMap[String, String]()

  private def resolveOllamaHost(): String =
    sys.env.get("OLLAMA_HOST")
      .orElse(sys.env.get("OLLAMO_HOST"))
      .getOrElse("http://ollama:11434")

  private def sha256(input: String): String = {
    val md = MessageDigest.getInstance("SHA-256")
    md.digest(input.getBytes(StandardCharsets.UTF_8)).map("%02x".format(_)).mkString.take(24)
  }

  private def parseQueryParams(rawQuery: String): Map[String, String] = {
    Option(rawQuery).filter(_.nonEmpty).map { q =>
      q.split("&").flatMap { pair =>
        pair.split("=", 2) match {
          case Array(k, v) =>
            Some(URLDecoder.decode(k, "UTF-8") -> URLDecoder.decode(v, "UTF-8"))
          case _ => None
        }
      }.toMap
    }.getOrElse(Map.empty)
  }

  private def loadCachedPayload(cacheKey: String): Option[String] = {
    Option(stepCache.get(cacheKey)).orElse {
      val file = cacheDir.resolve(s"$cacheKey.json").toFile
      if (file.exists()) {
        val content = Using(scala.io.Source.fromFile(file, "UTF-8"))(_.mkString).toOption
        content.foreach(stepCache.put(cacheKey, _))
        content
      } else None
    }
  }

  private def saveCachedPayload(cacheKey: String, payload: String): Unit = {
    stepCache.put(cacheKey, payload)
    Files.write(cacheDir.resolve(s"$cacheKey.json"), payload.getBytes(StandardCharsets.UTF_8))
  }

  private def humanizeAtom(atom: String): String =
    atom
      .stripPrefix("artifact_")
      .stripPrefix("step_")
      .split("_")
      .filter(_.nonEmpty)
      .map(_.capitalize)
      .mkString(" ")

  private def inferActionLabel(from: String, to: String): String = {
    val combined = s"${from}_${to}"
    if (combined.contains("rfi") || combined.contains("rfp") || combined.contains("rfq") || combined.contains("vendor") || combined.contains("procure")) {
      s"Procure: ${humanizeAtom(to)}"
    } else if (to.startsWith("artifact_")) {
      s"Emit ${humanizeAtom(to)}"
    } else if (combined.contains("verify") || combined.contains("inspect") || combined.contains("qa") || combined.contains("test")) {
      s"Verify ${humanizeAtom(to)}"
    } else {
      s"${humanizeAtom(from)} -> ${humanizeAtom(to)}"
    }
  }

  server.createContext("/", new HttpHandler {
    override def handle(exchange: HttpExchange): Unit = {
      val uri = exchange.getRequestURI
      val path = uri.getPath

      if (path == "/") {
        val htmlContent = Using(scala.io.Source.fromFile("index.html"))(_.mkString).getOrElse("UI Error")
        exchange.getResponseHeaders.set("Content-Type", "text/html; charset=UTF-8")
        exchange.sendResponseHeaders(200, htmlContent.getBytes(StandardCharsets.UTF_8).length)
        val os = exchange.getResponseBody
        os.write(htmlContent.getBytes(StandardCharsets.UTF_8))
        os.close()

      } else if (path == "/api/stream" && exchange.getRequestMethod == "POST") {
        exchange.getResponseHeaders.set("Content-Type", "text/event-stream; charset=UTF-8")
        exchange.getResponseHeaders.set("Cache-Control", "no-cache")
        exchange.getResponseHeaders.set("Connection", "keep-alive")
        exchange.getResponseHeaders.set("X-Accel-Buffering", "no")
        exchange.sendResponseHeaders(200, 0)

        val os = exchange.getResponseBody

        def sendStatus(msg: String): Unit = {
          val payload = ujson.Obj("status" -> msg).toString()
          os.write(s"data: $payload\n\n".getBytes(StandardCharsets.UTF_8))
          os.flush()
        }

        try {
          val body = new String(exchange.getRequestBody.readAllBytes(), StandardCharsets.UTF_8)
          val json = ujson.read(body)
          val prompt = json("prompt").str
          val stepId = json.obj.get("stepId").map(_.str).getOrElse(sha256(prompt))
          val tasks = json.obj.get("tasks").map(_.arr.map(_.str).toSeq).getOrElse(Seq.empty)
          val paramsJson = json.obj.get("parameters").map(_.toString()).getOrElse("{}")
          val forceRefresh = json.obj.get("forceRefresh").exists(_.bool)

          val cacheKey = sha256(s"$stepId|$prompt|$paramsJson")

          if (!forceRefresh) {
            loadCachedPayload(cacheKey) match {
              case Some(cachedJson) =>
                sendStatus("[1/4] Cache hit: loading step-specific Prolog facts...")
                sendStatus("[2/4] Cache hit: verified Trealla Prolog solution...")
                sendStatus("[3/4] Cache hit: loaded operational sequence synthesis...")
                sendStatus("[4/4] Serving cached action space topology...")
                os.write(s"data: $cachedJson\n\n".getBytes(StandardCharsets.UTF_8))
                os.flush()
                os.close()
                return
              case None => ()
            }
          }

          sendStatus(s"[1/4] Querying Gemma 2B for step-specific Prolog facts ($stepId)...")
          val rawFacts = callOllamaForProlog(prompt, tasks, paramsJson, sendStatus)
          val sanitizedFacts = sanitizePrologAst(rawFacts, tasks)

          sendStatus("[2/4] Consulting logic.pl with step facts in Trealla Prolog...")
          val factsFile = cacheDir.resolve(s"${cacheKey}_facts.pl").toFile
          val pdfFile = cacheDir.resolve(s"$cacheKey.pdf").toFile

          Using(new PrintWriter(factsFile, StandardCharsets.UTF_8)) { pw =>
            pw.write(sanitizedFacts + "\n")
          }

          val prologOutput = runProlog(logicFile.getAbsolutePath, factsFile.getAbsolutePath)
          sendStatus(s"[2/4] Trealla Prolog solver complete: ${prologOutput.take(80)}")

          sendStatus("[3/4] Running RAG synthesis for step operational sequence...")
          val stochasticExplanation = callOllamaForExplanation(prompt, sanitizedFacts, prologOutput, sendStatus)

          sendStatus("[4/4] Compiling step PDF report and graph topology...")
          generatePdf(pdfFile, prompt, sanitizedFacts, s"$prologOutput\nExplanation:\n$stochasticExplanation")

          val parsedEdges = parseEdgesToJson(sanitizedFacts)
          val parsedPaths = parsePathsToJson(prologOutput)

          val completeObj = ujson.Obj(
            "complete" -> true,
            "cacheKey" -> cacheKey,
            "cached" -> false,
            "llmResponse" -> sanitizedFacts,
            "edges" -> parsedEdges,
            "paths" -> parsedPaths,
            "prologOutput" -> prologOutput,
            "explanation" -> stochasticExplanation
          ).toString()

          saveCachedPayload(cacheKey, completeObj)

          os.write(s"data: $completeObj\n\n".getBytes(StandardCharsets.UTF_8))
          os.flush()
          os.close()

        } catch {
          case e: Exception =>
            val sw = new StringWriter()
            e.printStackTrace(new PrintWriter(sw))
            val errObj = ujson.Obj("status" -> s"Error: ${e.getMessage}").toString()
            os.write(s"data: $errObj\n\n".getBytes(StandardCharsets.UTF_8))
            os.flush()
            os.close()
        }

      } else if (path == "/api/kb") {
        val params = parseQueryParams(uri.getRawQuery)
        if (exchange.getRequestMethod == "GET") {
          val requestedKey = params.get("cacheKey").map(_.replaceAll("[^a-f0-9]", "")).filter(_.nonEmpty)
          val targetFacts = requestedKey
            .map(k => cacheDir.resolve(s"${k}_facts.pl").toFile)
            .filter(_.exists())
            .orElse {
              Option(cacheDir.toFile.listFiles())
                .flatMap(_.filter(_.getName.endsWith("_facts.pl")).sortBy(-_.lastModified()).headOption)
            }

          val (resolvedKey, factsContent) = targetFacts match {
            case Some(f) =>
              val key = f.getName.stripSuffix("_facts.pl")
              val text = Using(scala.io.Source.fromFile(f, "UTF-8"))(_.mkString).getOrElse("")
              (key, text)
            case None =>
              ("", "")
          }

          val respBytes = ujson.Obj(
            "cacheKey" -> resolvedKey,
            "facts" -> factsContent,
            "edges" -> parseEdgesToJson(factsContent)
          ).toString().getBytes(StandardCharsets.UTF_8)

          exchange.getResponseHeaders.set("Content-Type", "application/json; charset=UTF-8")
          exchange.sendResponseHeaders(200, respBytes.length)
          val os = exchange.getResponseBody
          os.write(respBytes)
          os.close()

        } else if (exchange.getRequestMethod == "POST") {
          try {
            val body = new String(exchange.getRequestBody.readAllBytes(), StandardCharsets.UTF_8)
            val json = ujson.read(body)
            val rawFacts = json("facts").str
            val prevKey = json.obj.get("cacheKey").map(_.str.replaceAll("[^a-f0-9]", "")).filter(_.nonEmpty)
            val cacheKey = prevKey.getOrElse(sha256(rawFacts))

            val sanitizedFacts = sanitizePrologAst(rawFacts, Seq.empty)
            val factsFile = cacheDir.resolve(s"${cacheKey}_facts.pl").toFile
            val pdfFile = cacheDir.resolve(s"$cacheKey.pdf").toFile

            Using(new PrintWriter(factsFile, StandardCharsets.UTF_8)) { pw =>
              pw.write(sanitizedFacts + "\n")
            }

            val prologOutput = runProlog(logicFile.getAbsolutePath, factsFile.getAbsolutePath)
            val parsedEdges = parseEdgesToJson(sanitizedFacts)
            val parsedPaths = parsePathsToJson(prologOutput)

            val existing = loadCachedPayload(cacheKey).flatMap(s => Try(ujson.read(s)).toOption)
            val explanation = existing.flatMap(_.obj.get("explanation").map(_.str)).getOrElse("Updated via Prolog KB Editor.")

            generatePdf(pdfFile, s"Manual KB Edit ($cacheKey)", sanitizedFacts, s"$prologOutput\nExplanation:\n$explanation")

            val completeObj = ujson.Obj(
              "complete" -> true,
              "cacheKey" -> cacheKey,
              "cached" -> false,
              "llmResponse" -> sanitizedFacts,
              "edges" -> parsedEdges,
              "paths" -> parsedPaths,
              "prologOutput" -> prologOutput,
              "explanation" -> explanation
            ).toString()

            saveCachedPayload(cacheKey, completeObj)

            val respBytes = completeObj.getBytes(StandardCharsets.UTF_8)
            exchange.getResponseHeaders.set("Content-Type", "application/json; charset=UTF-8")
            exchange.sendResponseHeaders(200, respBytes.length)
            val os = exchange.getResponseBody
            os.write(respBytes)
            os.close()
          } catch {
            case e: Exception =>
              val errBytes = ujson.Obj("error" -> e.getMessage).toString().getBytes(StandardCharsets.UTF_8)
              exchange.getResponseHeaders.set("Content-Type", "application/json; charset=UTF-8")
              exchange.sendResponseHeaders(400, errBytes.length)
              val os = exchange.getResponseBody
              os.write(errBytes)
              os.close()
          }
        } else {
          exchange.sendResponseHeaders(405, 0)
          exchange.getResponseBody.close()
        }

      } else if (path == "/api/pdf") {
        val params = parseQueryParams(uri.getRawQuery)
        val targetFile = params.get("cacheKey")
          .map(k => cacheDir.resolve(s"${k.replaceAll("[^a-f0-9]", "")}.pdf").toFile)
          .filter(_.exists())
          .getOrElse(new File("report.pdf"))

        if (targetFile.exists()) {
          exchange.getResponseHeaders.set("Content-Type", "application/pdf")
          exchange.getResponseHeaders.set("Content-Disposition", s"attachment; filename=${targetFile.getName}")
          exchange.sendResponseHeaders(200, targetFile.length())
          val os = exchange.getResponseBody
          val fis = new FileInputStream(targetFile)
          fis.transferTo(os)
          fis.close()
          os.close()
        } else {
          exchange.sendResponseHeaders(404, 0)
          exchange.getResponseBody.close()
        }
      } else {
        exchange.sendResponseHeaders(404, 0)
        exchange.getResponseBody.close()
      }
    }
  })

  server.setExecutor(null)
  println("Server started on port 8080...")
  server.start()

  def callOllamaStreamingWithRetry(
      payload: ujson.Obj,
      phaseLabel: String,
      sendStatus: String => Unit,
      maxRetries: Int = 5,
      delayMs: Long = 3000
  ): String = {
    val ollamaHost = resolveOllamaHost()
    var attempt = 0
    var lastEx: Exception = null

    while (attempt < maxRetries) {
      try {
        val streamingPayload = ujson.read(payload.toString()).obj
        streamingPayload("stream") = true

        val url = URI.create(s"$ollamaHost/api/generate").toURL
        val conn = url.openConnection().asInstanceOf[HttpURLConnection]
        conn.setRequestMethod("POST")
        conn.setRequestProperty("Content-Type", "application/json")
        conn.setDoOutput(true)
        conn.setConnectTimeout(15000)
        conn.setReadTimeout(120000)

        val reqOut = conn.getOutputStream
        reqOut.write(ujson.write(streamingPayload).getBytes(StandardCharsets.UTF_8))
        reqOut.flush()
        reqOut.close()

        val reader = new BufferedReader(new InputStreamReader(conn.getInputStream, StandardCharsets.UTF_8))
        val fullResponse = new StringBuilder
        var tokenCount = 0
        var line: String = null

        while ({ line = reader.readLine(); line != null }) {
          if (line.trim.nonEmpty) {
            Try(ujson.read(line)).foreach { chunk =>
              val token = chunk.obj.get("response").map(_.str).getOrElse("")
              if (token.nonEmpty) {
                fullResponse.append(token)
                tokenCount += 1
                if (tokenCount == 1 || tokenCount % 15 == 0) {
                  val preview = fullResponse.toString.trim.takeRight(42).replace("\n", " ")
                  sendStatus(s"$phaseLabel ($tokenCount tokens): ...$preview")
                }
              }
            }
          }
        }
        reader.close()
        conn.disconnect()
        return fullResponse.toString
      } catch {
        case e: Exception =>
          lastEx = e
          attempt += 1
          sendStatus(s"$phaseLabel connection retry $attempt/$maxRetries...")
          Thread.sleep(delayMs)
      }
    }
    throw new RuntimeException(s"Failed to connect to Ollama after $maxRetries attempts: ${lastEx.getMessage}", lastEx)
  }

  def callOllamaForProlog(
      prompt: String,
      tasks: Seq[String],
      paramsJson: String,
      sendStatus: String => Unit
  ): String = {
    val taskList =
      if (tasks.nonEmpty) tasks.zipWithIndex.map { case (t, i) => s"${i + 1}. $t" }.mkString("\n")
      else "Derive sub-steps directly from the directive."

    val systemPrompt =
      s"""Output ONLY valid Prolog facts matching:
edge(from_state, to_state, capacity_int, variance_float, cost_usd_float).

Rules:
- Create 8 to 12 directed edges forming a connected DAG covering procurement (rfi, sow, rfp_rfq, vendor_vetting, award_po), engineering/compliance execution, inspection, and deliverable release.
- Use descriptive lowercase_snake_case atoms without quotes.
- capacity_int must be a positive integer (e.g., 10).
- variance_float must be a decimal between 0.01 and 0.30 (e.g., 0.06).
- cost_usd_float must be a non-negative USD estimate for that transition (e.g., 1250.00).
- Include at least 2 parallel branches that reconverge before the final state.
- Output nothing except edge(...) lines ending with a period.

Step Directive: $prompt
Step Parameters: $paramsJson
Step Tasks:
$taskList"""

    val payload = ujson.Obj(
      "model" -> "gemma:2b",
      "prompt" -> systemPrompt,
      "stream" -> true,
      "options" -> ujson.Obj(
        "num_predict" -> 1024,
        "temperature" -> 0.35
      )
    )
    callOllamaStreamingWithRetry(payload, "[1/4] Gemma 2B Prolog AST stream", sendStatus)
  }

  private def toAtom(raw: String): String = {
    val cleaned = raw.trim.toLowerCase
      .replaceAll("[^a-z0-9_]+", "_")
      .replaceAll("^_+|_+$", "")
    if (cleaned.isEmpty) "step_node"
    else if (cleaned.head.isDigit) s"s_$cleaned"
    else cleaned
  }

  private def defaultEdgeCost(from: String, to: String, cap: Int): Double = {
    val combined = s"${from}_${to}"
    val base =
      if (combined.contains("rfp") || combined.contains("rfq") || combined.contains("award") || combined.contains("procure")) 2500.0
      else if (combined.contains("rfi") || combined.contains("sow") || combined.contains("vetting")) 950.0
      else if (combined.contains("verify") || combined.contains("inspect") || combined.contains("qa")) 1400.0
      else 1800.0
    BigDecimal(base * math.sqrt(math.max(1, cap))).setScale(2, BigDecimal.RoundingMode.HALF_UP).toDouble
  }

  def sanitizePrologAst(raw: String, tasks: Seq[String]): String = {
    val edge5Regex =
      """edge\s*\(\s*['"]?([a-zA-Z0-9_\-\s]+?)['"]?\s*,\s*['"]?([a-zA-Z0-9_\-\s]+?)['"]?\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*\)\s*\.?""".r
    val edge4Regex =
      """edge\s*\(\s*['"]?([a-zA-Z0-9_\-\s]+?)['"]?\s*,\s*['"]?([a-zA-Z0-9_\-\s]+?)['"]?\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*\)\s*\.?""".r

    val from5 = edge5Regex.findAllMatchIn(raw).flatMap { m =>
      val from = toAtom(m.group(1))
      val to = toAtom(m.group(2))
      val cap = math.max(1, m.group(3).toDouble.round.toInt)
      val lossRaw = m.group(4).toDouble
      val loss = if (lossRaw > 1.0) math.min(0.95, lossRaw / 100.0) else math.max(0.01, lossRaw)
      val cost = math.max(0.0, m.group(5).toDouble)
      if (from != to) Some(f"edge($from, $to, $cap, $loss%.2f, $cost%.2f).") else None
    }.toList

    val normalized =
      if (from5.nonEmpty) from5.distinct
      else {
        edge4Regex.findAllMatchIn(raw).flatMap { m =>
          val from = toAtom(m.group(1))
          val to = toAtom(m.group(2))
          val cap = math.max(1, m.group(3).toDouble.round.toInt)
          val lossRaw = m.group(4).toDouble
          val loss = if (lossRaw > 1.0) math.min(0.95, lossRaw / 100.0) else math.max(0.01, lossRaw)
          val cost = defaultEdgeCost(from, to, cap)
          if (from != to) Some(f"edge($from, $to, $cap, $loss%.2f, $cost%.2f).") else None
        }.toList.distinct
      }

    if (normalized.size >= 3) {
      normalized.mkString("\n")
    } else {
      val atoms =
        if (tasks.nonEmpty) tasks.map(t => toAtom(t.split("\\s+").take(4).mkString("_")))
        else Seq("rfi_market_scan", "sow_spec_lock", "rfp_rfq_bid_eval", "qa_signoff_release")

      val chain = ("rfi_market_scan" +: atoms :+ "deliverable_verified").distinct
      chain.sliding(2).zipWithIndex.map { case (Seq(a, b), idx) =>
        val cap = math.max(2, 12 - idx)
        val loss = 0.04 + (idx * 0.01)
        val cost = defaultEdgeCost(a, b, cap) + (idx * 350.0)
        f"edge($a, $b, $cap, $loss%.2f, $cost%.2f)."
      }.mkString("\n")
    }
  }

  def parseEdgesToJson(facts: String): ujson.Arr = {
    val edge5Regex = """edge\s*\(\s*([a-z0-9_]+)\s*,\s*([a-z0-9_]+)\s*,\s*(\d+)\s*,\s*([\d\.]+)\s*,\s*([\d\.]+)\s*\)\s*\.""".r
    val edge4Regex = """edge\s*\(\s*([a-z0-9_]+)\s*,\s*([a-z0-9_]+)\s*,\s*(\d+)\s*,\s*([\d\.]+)\s*\)\s*\.""".r
    val arr = ujson.Arr()
    val matches5 = edge5Regex.findAllMatchIn(facts).toList
    if (matches5.nonEmpty) {
      for (m <- matches5) {
        val from = m.group(1)
        val to = m.group(2)
        val cap = m.group(3).toInt
        val loss = m.group(4).toDouble
        val cost = m.group(5).toDouble
        arr.value.append(ujson.Obj(
          "from" -> from,
          "to" -> to,
          "actionLabel" -> inferActionLabel(from, to),
          "capacity" -> cap,
          "loss" -> loss,
          "cost" -> cost
        ))
      }
    } else {
      for (m <- edge4Regex.findAllMatchIn(facts)) {
        val from = m.group(1)
        val to = m.group(2)
        val cap = m.group(3).toInt
        val loss = m.group(4).toDouble
        val cost = defaultEdgeCost(from, to, cap)
        arr.value.append(ujson.Obj(
          "from" -> from,
          "to" -> to,
          "actionLabel" -> inferActionLabel(from, to),
          "capacity" -> cap,
          "loss" -> loss,
          "cost" -> cost
        ))
      }
    }
    arr
  }

  def parsePathsToJson(prologOut: String): ujson.Arr = {
    val path5Regex = """\[([a-z0-9_,\s]+)\]-([\d\.]+)-([\d\.]+)""".r
    val path4Regex = """\[([a-z0-9_,\s]+)\]-([\d\.]+)""".r
    val arr = ujson.Arr()
    val matches5 = path5Regex.findAllMatchIn(prologOut).toList
    if (matches5.nonEmpty) {
      for (m <- matches5) {
        val nodes = m.group(1).split(",").map(_.trim).filter(_.nonEmpty)
        val loss = Try(m.group(2).toDouble).getOrElse(0.0)
        val cost = Try(m.group(3).toDouble).getOrElse(0.0)
        arr.value.append(ujson.Obj(
          "path" -> ujson.Arr.from(nodes),
          "loss" -> loss,
          "cost" -> cost
        ))
      }
    } else {
      for (m <- path4Regex.findAllMatchIn(prologOut)) {
        val nodes = m.group(1).split(",").map(_.trim).filter(_.nonEmpty)
        val loss = Try(m.group(2).toDouble).getOrElse(0.0)
        arr.value.append(ujson.Obj(
          "path" -> ujson.Arr.from(nodes),
          "loss" -> loss,
          "cost" -> 0.0
        ))
      }
    }
    arr
  }

  def runProlog(logicPath: String, factsPath: String): String = {
    Seq(
      "tpl",
      logicPath,
      factsPath,
      "-g",
      "paths_of_goodness(Paths), write(Paths), nl, halt."
    ).!!.trim
  }

  def callOllamaForExplanation(prompt: String, facts: String, routes: String, sendStatus: String => Unit): String = {
    val feedbackPrompt =
      s"""You are writing an assembly, procurement, and execution manual for a single workflow step.
Step Directive: $prompt
Generated Prolog Edges (edge(from, to, capacity, variance, cost_usd)):
$facts

Computed Trealla Prolog Paths, Variance Costs & USD Costs:
$routes

Write 1 short, plain-English action sentence per transition explaining how to complete that procurement, engineering, or inspection gate safely and within capacity and budget. Do not use markdown, bullet points, asterisks, or code blocks—output plain sentences only."""

    val payload = ujson.Obj(
      "model" -> "gemma:2b",
      "prompt" -> feedbackPrompt,
      "stream" -> true,
      "options" -> ujson.Obj("num_predict" -> 768, "temperature" -> 0.3)
    )
    callOllamaStreamingWithRetry(payload, "[3/4] Gemma 2B manual synthesis stream", sendStatus)
  }

  def generatePdf(targetFile: File, prompt: String, llm: String, prolog: String): Unit = {
    val edge5Regex = """edge\s*\(\s*([a-z0-9_]+)\s*,\s*([a-z0-9_]+)\s*,\s*(\d+)\s*,\s*([\d\.]+)\s*,\s*([\d\.]+)\s*\)\s*\.""".r
    val edges = edge5Regex.findAllMatchIn(llm).toList

    val document = new Document()
    PdfWriter.getInstance(document, new java.io.FileOutputStream(targetFile))
    document.open()
    document.add(new Paragraph("STEP ASSEMBLY, ACQUISITION & EXECUTION MANUAL"))
    document.add(new Paragraph(s"Directive: $prompt\n\n"))

    edges.zipWithIndex.foreach { case (m, idx) =>
      val stepNum = f"${idx + 1}%02d"
      val fromAtom = m.group(1)
      val toAtom = m.group(2)
      val fromTitle = humanizeAtom(fromAtom)
      val toTitle = humanizeAtom(toAtom)
      val action = inferActionLabel(fromAtom, toAtom)
      val cap = m.group(3)
      val lossPct = math.round(m.group(4).toDouble * 100)
      val costUsd = f"$$${m.group(5).toDouble}%,.2f"
      document.add(new Paragraph(
        s"STEP $stepNum: $fromTitle -> $toTitle ($action)  [Max Capacity: ${cap}x | Variance: $lossPct% | Est. Cost: $costUsd]"
      ))
    }

    document.add(new Paragraph(s"\nSection Overview & Verification:\n$prolog"))
    document.close()
  }
}