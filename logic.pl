:- dynamic(edge/4).
:- discontiguous(edge/4).
:- table state_cost/3.

start_node(Node) :-
    edge(Node, _, _, _),
    \+ edge(_, Node, _, _).
start_node(Node) :-
    \+ (edge(N, _, _, _), \+ edge(_, N, _, _)),
    once(edge(Node, _, _, _)).

end_node(Node) :-
    edge(_, Node, _, _),
    \+ edge(Node, _, _, _).
end_node(Node) :-
    \+ (edge(_, N, _, _), \+ edge(N, _, _, _)),
    edge(_, Node, _, _),
    !.

state_cost(Node, End, Cost) :-
    edge(Node, End, _, Cost).
state_cost(Node, End, TotalCost) :-
    edge(Node, Next, _, Cost),
    Node \= End,
    state_cost(Next, End, SubCost),
    TotalCost is Cost + SubCost.

paths_of_goodness(Paths) :-
    start_node(Start),
    end_node(End),
    Start \= End,
    findall(Path-Loss, valid_dp_path(Start, End, [Start], Path, 0, Loss, 2.50), Paths).

valid_dp_path(Node, Node, AccPath, Path, AccLoss, AccLoss, MaxLoss) :-
    AccLoss =< MaxLoss,
    reverse(AccPath, Path).
valid_dp_path(Curr, End, AccPath, Path, AccLoss, TotalLoss, MaxLoss) :-
    edge(Curr, Next, _, Loss),
    \+ member(Next, AccPath),
    NewLoss is AccLoss + Loss,
    NewLoss =< MaxLoss,
    valid_dp_path(Next, End, [Next|AccPath], Path, NewLoss, TotalLoss, MaxLoss).