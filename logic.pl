:- dynamic(edge/5).
:- discontiguous(edge/5).
:- table state_cost/3.

start_node(Node) :-
    edge(Node, _, _, _, _),
    \+ edge(_, Node, _, _, _).
start_node(Node) :-
    \+ (edge(N, _, _, _, _), \+ edge(_, N, _, _, _)),
    once(edge(Node, _, _, _, _)).

end_node(Node) :-
    edge(_, Node, _, _, _),
    \+ edge(Node, _, _, _, _).
end_node(Node) :-
    \+ (edge(_, N, _, _, _), \+ edge(N, _, _, _, _)),
    edge(_, Node, _, _, _),
    !.

state_cost(Node, End, Cost) :-
    edge(Node, End, _, Cost, _).
state_cost(Node, End, TotalCost) :-
    edge(Node, Next, _, Cost, _),
    Node \= End,
    state_cost(Next, End, SubCost),
    TotalCost is Cost + SubCost.

paths_of_goodness(Paths) :-
    start_node(Start),
    end_node(End),
    Start \= End,
    findall(Path-Loss-Cost, valid_dp_path(Start, End, [Start], Path, 0, Loss, 0.0, Cost, 2.50), Paths).

valid_dp_path(Node, Node, AccPath, Path, AccLoss, AccLoss, AccCost, AccCost, MaxLoss) :-
    AccLoss =< MaxLoss,
    reverse(AccPath, Path).
valid_dp_path(Curr, End, AccPath, Path, AccLoss, TotalLoss, AccCost, TotalCost, MaxLoss) :-
    edge(Curr, Next, _, Loss, EdgeCost),
    \+ member(Next, AccPath),
    NewLoss is AccLoss + Loss,
    NewLoss =< MaxLoss,
    NewCost is AccCost + EdgeCost,
    valid_dp_path(Next, End, [Next|AccPath], Path, NewLoss, TotalLoss, NewCost, TotalCost, MaxLoss).