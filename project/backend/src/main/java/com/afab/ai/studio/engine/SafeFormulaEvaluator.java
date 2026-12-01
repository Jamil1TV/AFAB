package com.afab.ai.studio.engine;

import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.MathContext;
import java.math.RoundingMode;
import java.util.*;

/**
 * Strictly restricted recursive-descent AST parser and evaluator over BigDecimal.
 * Zero eval, zero reflection, zero JS/Groovy/SQL execution.
 */
@Component
public class SafeFormulaEvaluator {

    private static final int MAX_EXPRESSION_LENGTH = 512;
    private static final int MAX_TOKENS = 128;
    private static final int MAX_DEPTH = 32;
    private static final BigDecimal MAX_MAGNITUDE = new BigDecimal("1000000000000000"); // 1e15
    private static final MathContext MC = MathContext.DECIMAL64;

    private static final Set<String> ALLOWED_FUNCTIONS = Set.of(
            "min", "max", "avg", "sum", "abs", "round", "clamp", "pow", "sqrt", "pct", "if", "npv"
    );

    public static class FormulaException extends IllegalArgumentException {
        public FormulaException(String message) {
            super(message);
        }
    }

    private enum TokenType {
        NUMBER, IDENT, OP, LPAREN, RPAREN, COMMA, EOF
    }

    private record Token(TokenType type, String text, int pos) {}

    public Set<String> validateSyntax(String expression, Set<String> allowedVariables) {
        List<Token> tokens = tokenize(expression);
        Parser parser = new Parser(tokens);
        AstNode root = parser.parse();
        Set<String> referencedVars = new LinkedHashSet<>();
        root.collectVariables(referencedVars);
        if (allowedVariables != null && !allowedVariables.isEmpty()) {
            for (String var : referencedVars) {
                if (!allowedVariables.contains(var)) {
                    throw new FormulaException("Unknown variable '" + var + "'. Allowed: " + allowedVariables);
                }
            }
        }
        return referencedVars;
    }

    public BigDecimal evaluate(String expression, Map<String, BigDecimal> variables) {
        List<Token> tokens = tokenize(expression);
        Parser parser = new Parser(tokens);
        AstNode root = parser.parse();
        Map<String, BigDecimal> normalized = new HashMap<>();
        if (variables != null) {
            variables.forEach((k, v) -> {
                if (k != null) {
                    normalized.put(k.toLowerCase(Locale.ROOT), v);
                }
            });
        }
        BigDecimal res = root.eval(normalized, 0);
        if (res == null || res.abs().compareTo(MAX_MAGNITUDE) > 0) {
            throw new FormulaException("Formula result exceeds numeric safety bounds (+/- 1e15).");
        }
        return res.setScale(4, RoundingMode.HALF_UP).stripTrailingZeros();
    }

    private List<Token> tokenize(String expr) {
        if (expr == null || expr.isBlank()) {
            throw new FormulaException("Custom formula expression cannot be empty.");
        }
        if (expr.length() > MAX_EXPRESSION_LENGTH) {
            throw new FormulaException("Formula exceeds maximum length of " + MAX_EXPRESSION_LENGTH + " characters.");
        }
        List<Token> tokens = new ArrayList<>();
        int i = 0;
        int n = expr.length();
        while (i < n) {
            char c = expr.charAt(i);
            if (Character.isWhitespace(c)) {
                i++;
                continue;
            }
            if (tokens.size() >= MAX_TOKENS) {
                throw new FormulaException("Formula exceeds maximum token limit (" + MAX_TOKENS + ").");
            }
            if (c == '(') {
                tokens.add(new Token(TokenType.LPAREN, "(", i++));
            } else if (c == ')') {
                tokens.add(new Token(TokenType.RPAREN, ")", i++));
            } else if (c == ',') {
                tokens.add(new Token(TokenType.COMMA, ",", i++));
            } else if (Character.isDigit(c) || (c == '.' && i + 1 < n && Character.isDigit(expr.charAt(i + 1)))) {
                int start = i;
                boolean seenDot = false;
                while (i < n) {
                    char ch = expr.charAt(i);
                    if (Character.isDigit(ch)) {
                        i++;
                    } else if (ch == '.' && !seenDot) {
                        seenDot = true;
                        i++;
                    } else {
                        break;
                    }
                }
                tokens.add(new Token(TokenType.NUMBER, expr.substring(start, i), start));
            } else if (Character.isLetter(c) || c == '_') {
                int start = i;
                while (i < n && (Character.isLetterOrDigit(expr.charAt(i)) || expr.charAt(i) == '_')) {
                    i++;
                }
                String ident = expr.substring(start, i).toLowerCase(Locale.ROOT);
                tokens.add(new Token(TokenType.IDENT, ident, start));
            } else if ("+-*/^><=!".indexOf(c) >= 0) {
                int start = i;
                if (i + 1 < n) {
                    String two = expr.substring(i, i + 2);
                    if (two.equals(">=") || two.equals("<=") || two.equals("==") || two.equals("!=")) {
                        tokens.add(new Token(TokenType.OP, two, start));
                        i += 2;
                        continue;
                    }
                }
                if (c == '=') {
                    throw new FormulaException("Use '==' for equality comparison at position " + start);
                }
                tokens.add(new Token(TokenType.OP, String.valueOf(c), start));
                i++;
            } else if (c == '&' && i + 1 < n && expr.charAt(i + 1) == '&') {
                tokens.add(new Token(TokenType.OP, "&&", i));
                i += 2;
            } else if (c == '|' && i + 1 < n && expr.charAt(i + 1) == '|') {
                tokens.add(new Token(TokenType.OP, "||", i));
                i += 2;
            } else {
                throw new FormulaException("Disallowed character '" + c + "' at position " + i);
            }
        }
        tokens.add(new Token(TokenType.EOF, "", n));
        return tokens;
    }

    private interface AstNode {
        BigDecimal eval(Map<String, BigDecimal> vars, int depth);
        void collectVariables(Set<String> out);
    }

    private static class Parser {
        private final List<Token> tokens;
        private int idx = 0;

        Parser(List<Token> tokens) {
            this.tokens = tokens;
        }

        AstNode parse() {
            AstNode node = parseOr();
            if (peek().type() != TokenType.EOF) {
                throw new FormulaException("Unexpected token '" + peek().text() + "' at position " + peek().pos());
            }
            return node;
        }

        private Token peek() {
            return tokens.get(idx);
        }

        private Token consume() {
            return tokens.get(idx++);
        }

        private boolean matchOp(String op) {
            if (peek().type() == TokenType.OP && peek().text().equals(op)) {
                idx++;
                return true;
            }
            return false;
        }

        private AstNode parseOr() {
            AstNode left = parseAnd();
            while (matchOp("||")) {
                AstNode right = parseAnd();
                AstNode l = left;
                left = new BinaryNode("||", l, right);
            }
            return left;
        }

        private AstNode parseAnd() {
            AstNode left = parseComparison();
            while (matchOp("&&")) {
                AstNode right = parseComparison();
                AstNode l = left;
                left = new BinaryNode("&&", l, right);
            }
            return left;
        }

        private AstNode parseComparison() {
            AstNode left = parseAddSub();
            while (peek().type() == TokenType.OP &&
                    Set.of(">", ">=", "<", "<=", "==", "!=").contains(peek().text())) {
                String op = consume().text();
                AstNode right = parseAddSub();
                left = new BinaryNode(op, left, right);
            }
            return left;
        }

        private AstNode parseAddSub() {
            AstNode left = parseMulDiv();
            while (peek().type() == TokenType.OP && (peek().text().equals("+") || peek().text().equals("-"))) {
                String op = consume().text();
                AstNode right = parseMulDiv();
                left = new BinaryNode(op, left, right);
            }
            return left;
        }

        private AstNode parseMulDiv() {
            AstNode left = parsePower();
            while (peek().type() == TokenType.OP && (peek().text().equals("*") || peek().text().equals("/"))) {
                String op = consume().text();
                AstNode right = parsePower();
                left = new BinaryNode(op, left, right);
            }
            return left;
        }

        private AstNode parsePower() {
            AstNode base = parseUnary();
            if (matchOp("^")) {
                AstNode exp = parsePower();
                return new BinaryNode("^", base, exp);
            }
            return base;
        }

        private AstNode parseUnary() {
            if (matchOp("-")) {
                return new UnaryNode("-", parseUnary());
            }
            if (matchOp("+")) {
                return parseUnary();
            }
            if (matchOp("!")) {
                return new UnaryNode("!", parseUnary());
            }
            return parsePrimary();
        }

        private AstNode parsePrimary() {
            Token t = peek();
            if (t.type() == TokenType.NUMBER) {
                consume();
                try {
                    BigDecimal val = new BigDecimal(t.text());
                    return new LiteralNode(val);
                } catch (NumberFormatException e) {
                    throw new FormulaException("Invalid number literal '" + t.text() + "'");
                }
            }
            if (t.type() == TokenType.IDENT) {
                consume();
                if (peek().type() == TokenType.LPAREN) {
                    String fn = t.text();
                    if (!ALLOWED_FUNCTIONS.contains(fn)) {
                        throw new FormulaException("Function '" + fn + "' is not in the whitelisted financial functions.");
                    }
                    consume(); // '('
                    List<AstNode> args = new ArrayList<>();
                    if (peek().type() != TokenType.RPAREN) {
                        args.add(parseOr());
                        while (peek().type() == TokenType.COMMA) {
                            consume();
                            args.add(parseOr());
                        }
                    }
                    if (peek().type() != TokenType.RPAREN) {
                        throw new FormulaException("Expected ')' closing function call '" + fn + "'");
                    }
                    consume();
                    return new FunctionNode(fn, args);
                }
                return new VarNode(t.text());
            }
            if (t.type() == TokenType.LPAREN) {
                consume();
                AstNode inner = parseOr();
                if (peek().type() != TokenType.RPAREN) {
                    throw new FormulaException("Missing closing ')' for parenthesized expression.");
                }
                consume();
                return inner;
            }
            throw new FormulaException("Unexpected token '" + t.text() + "' at position " + t.pos());
        }
    }

    private record LiteralNode(BigDecimal value) implements AstNode {
        @Override
        public BigDecimal eval(Map<String, BigDecimal> vars, int depth) {
            return value;
        }

        @Override
        public void collectVariables(Set<String> out) {}
    }

    private record VarNode(String name) implements AstNode {
        @Override
        public BigDecimal eval(Map<String, BigDecimal> vars, int depth) {
            if (!vars.containsKey(name) || vars.get(name) == null) {
                throw new FormulaException("Missing non-null numeric input for variable '" + name + "'");
            }
            return vars.get(name);
        }

        @Override
        public void collectVariables(Set<String> out) {
            out.add(name);
        }
    }

    private record UnaryNode(String op, AstNode child) implements AstNode {
        @Override
        public BigDecimal eval(Map<String, BigDecimal> vars, int depth) {
            if (depth > MAX_DEPTH) throw new FormulaException("Expression nesting depth exceeded.");
            BigDecimal v = child.eval(vars, depth + 1);
            return switch (op) {
                case "-" -> v.negate();
                case "!" -> v.compareTo(BigDecimal.ZERO) == 0 ? BigDecimal.ONE : BigDecimal.ZERO;
                default -> throw new FormulaException("Unsupported unary op: " + op);
            };
        }

        @Override
        public void collectVariables(Set<String> out) {
            child.collectVariables(out);
        }
    }

    private record BinaryNode(String op, AstNode left, AstNode right) implements AstNode {
        @Override
        public BigDecimal eval(Map<String, BigDecimal> vars, int depth) {
            if (depth > MAX_DEPTH) throw new FormulaException("Expression nesting depth exceeded.");
            BigDecimal a = left.eval(vars, depth + 1);
            BigDecimal b = right.eval(vars, depth + 1);
            return switch (op) {
                case "+" -> a.add(b, MC);
                case "-" -> a.subtract(b, MC);
                case "*" -> a.multiply(b, MC);
                case "/" -> {
                    if (b.compareTo(BigDecimal.ZERO) == 0) {
                        throw new FormulaException("Division by zero detected in formula.");
                    }
                    yield a.divide(b, 8, RoundingMode.HALF_UP);
                }
                case "^" -> {
                    int exp = b.intValue();
                    if (BigDecimal.valueOf(exp).compareTo(b) != 0 || exp < -10 || exp > 20) {
                        throw new FormulaException("Exponent must be an integer between -10 and 20.");
                    }
                    yield a.pow(exp, MC);
                }
                case ">" -> a.compareTo(b) > 0 ? BigDecimal.ONE : BigDecimal.ZERO;
                case ">=" -> a.compareTo(b) >= 0 ? BigDecimal.ONE : BigDecimal.ZERO;
                case "<" -> a.compareTo(b) < 0 ? BigDecimal.ONE : BigDecimal.ZERO;
                case "<=" -> a.compareTo(b) <= 0 ? BigDecimal.ONE : BigDecimal.ZERO;
                case "==" -> a.compareTo(b) == 0 ? BigDecimal.ONE : BigDecimal.ZERO;
                case "!=" -> a.compareTo(b) != 0 ? BigDecimal.ONE : BigDecimal.ZERO;
                case "&&" -> (a.compareTo(BigDecimal.ZERO) != 0 && b.compareTo(BigDecimal.ZERO) != 0)
                        ? BigDecimal.ONE : BigDecimal.ZERO;
                case "||" -> (a.compareTo(BigDecimal.ZERO) != 0 || b.compareTo(BigDecimal.ZERO) != 0)
                        ? BigDecimal.ONE : BigDecimal.ZERO;
                default -> throw new FormulaException("Unsupported binary operator: " + op);
            };
        }

        @Override
        public void collectVariables(Set<String> out) {
            left.collectVariables(out);
            right.collectVariables(out);
        }
    }

    private record FunctionNode(String name, List<AstNode> args) implements AstNode {
        @Override
        public BigDecimal eval(Map<String, BigDecimal> vars, int depth) {
            if (depth > MAX_DEPTH) throw new FormulaException("Expression nesting depth exceeded.");
            if ("if".equals(name)) {
                if (args.size() != 3) throw new FormulaException("if(condition, trueVal, falseVal) requires 3 arguments.");
                BigDecimal cond = args.get(0).eval(vars, depth + 1);
                return cond.compareTo(BigDecimal.ZERO) != 0
                        ? args.get(1).eval(vars, depth + 1)
                        : args.get(2).eval(vars, depth + 1);
            }
            List<BigDecimal> vals = new ArrayList<>(args.size());
            for (AstNode a : args) {
                vals.add(a.eval(vars, depth + 1));
            }
            return switch (name) {
                case "min" -> {
                    requireMinArgs(vals, 1, "min");
                    yield vals.stream().min(BigDecimal::compareTo).orElse(BigDecimal.ZERO);
                }
                case "max" -> {
                    requireMinArgs(vals, 1, "max");
                    yield vals.stream().max(BigDecimal::compareTo).orElse(BigDecimal.ZERO);
                }
                case "sum" -> {
                    requireMinArgs(vals, 1, "sum");
                    yield vals.stream().reduce(BigDecimal.ZERO, BigDecimal::add);
                }
                case "avg" -> {
                    requireMinArgs(vals, 1, "avg");
                    BigDecimal total = vals.stream().reduce(BigDecimal.ZERO, BigDecimal::add);
                    yield total.divide(BigDecimal.valueOf(vals.size()), 8, RoundingMode.HALF_UP);
                }
                case "abs" -> {
                    requireExactArgs(vals, 1, "abs");
                    yield vals.get(0).abs();
                }
                case "round" -> {
                    if (vals.isEmpty() || vals.size() > 2) throw new FormulaException("round(val[, scale]) takes 1 or 2 args.");
                    int scale = vals.size() == 2 ? Math.max(0, Math.min(6, vals.get(1).intValue())) : 2;
                    yield vals.get(0).setScale(scale, RoundingMode.HALF_UP);
                }
                case "clamp" -> {
                    requireExactArgs(vals, 3, "clamp");
                    BigDecimal v = vals.get(0), lo = vals.get(1), hi = vals.get(2);
                    if (lo.compareTo(hi) > 0) throw new FormulaException("clamp min cannot exceed max.");
                    yield v.max(lo).min(hi);
                }
                case "pow" -> {
                    requireExactArgs(vals, 2, "pow");
                    int exp = vals.get(1).intValue();
                    if (exp < -10 || exp > 20) throw new FormulaException("pow exponent must be -10..20.");
                    yield vals.get(0).pow(exp, MC);
                }
                case "sqrt" -> {
                    requireExactArgs(vals, 1, "sqrt");
                    if (vals.get(0).compareTo(BigDecimal.ZERO) < 0) {
                        throw new FormulaException("sqrt cannot take a negative value.");
                    }
                    yield vals.get(0).sqrt(MC);
                }
                case "pct" -> {
                    requireExactArgs(vals, 2, "pct");
                    if (vals.get(1).compareTo(BigDecimal.ZERO) == 0) {
                        throw new FormulaException("pct denominator cannot be zero.");
                    }
                    yield vals.get(0).multiply(BigDecimal.valueOf(100), MC)
                            .divide(vals.get(1), 6, RoundingMode.HALF_UP);
                }
                case "npv" -> {
                    requireMinArgs(vals, 2, "npv");
                    BigDecimal rate = vals.get(0).divide(BigDecimal.valueOf(100), 8, RoundingMode.HALF_UP);
                    if (rate.compareTo(new BigDecimal("-0.99")) <= 0) {
                        throw new FormulaException("npv discount rate must be > -99%.");
                    }
                    BigDecimal onePlusR = BigDecimal.ONE.add(rate);
                    BigDecimal npv = BigDecimal.ZERO;
                    for (int i = 1; i < vals.size(); i++) {
                        BigDecimal denom = onePlusR.pow(i, MC);
                        npv = npv.add(vals.get(i).divide(denom, 8, RoundingMode.HALF_UP));
                    }
                    yield npv;
                }
                default -> throw new FormulaException("Unknown function: " + name);
            };
        }

        private void requireExactArgs(List<BigDecimal> vals, int count, String fn) {
            if (vals.size() != count) {
                throw new FormulaException(fn + " requires exactly " + count + " arguments.");
            }
        }

        private void requireMinArgs(List<BigDecimal> vals, int min, String fn) {
            if (vals.size() < min) {
                throw new FormulaException(fn + " requires at least " + min + " argument(s).");
            }
        }

        @Override
        public void collectVariables(Set<String> out) {
            for (AstNode a : args) {
                a.collectVariables(out);
            }
        }
    }
}
